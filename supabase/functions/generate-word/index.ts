import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const CEFR_GUIDANCE: Record<string, string> = {
  A1: "Beginner — basic everyday words, concrete meanings, short simple sentences.",
  A2: "Elementary — high-frequency words for routine tasks, familiar topics, and clear examples.",
  B1: "Intermediate — practical words for work, study, and travel; clear straightforward explanations.",
  B2: "Upper-Intermediate — nuanced vocabulary, idiomatic expressions, and realistic workplace/study examples.",
  C1: "Advanced — sophisticated, precise vocabulary with subtle connotations and natural academic/professional context.",
  C2: "Mastery — refined, idiomatic, or specialized vocabulary with accurate nuance."
};

function resolveCefrLevel(rawLevel: unknown): { code: string; guidance: string } {
  const normalized = String(rawLevel || "B2").trim().toUpperCase();
  const code = Object.prototype.hasOwnProperty.call(CEFR_GUIDANCE, normalized)
    ? normalized
    : "B2";
  return { code, guidance: CEFR_GUIDANCE[code] };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY");
    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({ error: "GEMINI_API_KEY is not configured in Supabase secrets." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const { code: cefrLevel, guidance: levelGuidance } = resolveCefrLevel(body.cefrLevel);
    const dateKey = String(body.dateKey || "").trim();
    const forceRefresh = Boolean(body.forceRefresh);
    const cacheKey = `${dateKey}::${cefrLevel}`;

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const supabase = supabaseUrl && serviceRoleKey
      ? createClient(supabaseUrl, serviceRoleKey)
      : null;

    if (!forceRefresh && supabase && dateKey) {
      const { data: cached } = await supabase
        .from("oracle8_ai_cache")
        .select("*")
        .eq("cache_key", cacheKey)
        .maybeSingle();

      if (cached?.word && cached?.definition) {
        return new Response(
          JSON.stringify({
            word: cached.word,
            pos: cached.pos,
            phonetic: cached.phonetic,
            definition: cached.definition,
            example: cached.example,
            cefrLevel: cached.cefr_level || cefrLevel,
            cached: true
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    const prompt = `You are an English vocabulary teacher creating one daily word for a student.
Target CEFR Level: ${cefrLevel} (${levelGuidance})
Date Key: ${dateKey}

Rules:
1. Choose ONE English word that fits CEFR ${cefrLevel}.
2. Provide its part of speech ("pos": noun, verb, adjective, or adverb).
3. Provide standard IPA pronunciation ("phonetic").
4. Write a clear definition ("definition") calibrated to CEFR ${cefrLevel}.
5. Write one natural example sentence ("example") appropriate for CEFR ${cefrLevel}.

Return ONLY valid JSON with keys: "word", "pos", "phonetic", "definition", "example".`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.7
          }
        })
      }
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      throw new Error(`Gemini API error ${geminiRes.status}: ${errText}`);
    }

    const geminiData = await geminiRes.json();
    const rawJson = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const generated = JSON.parse(rawJson);

    const record = {
      cache_key: cacheKey,
      date_key: dateKey,
      cefr_level: cefrLevel,
      word: String(generated.word || "").trim(),
      pos: String(generated.pos || "word").trim(),
      phonetic: String(generated.phonetic || "").trim(),
      definition: String(generated.definition || "").trim(),
      example: String(generated.example || "").trim()
    };

    if (supabase && dateKey) {
      await supabase.from("oracle8_ai_cache").upsert(record, { onConflict: "cache_key" });
    }

    return new Response(
      JSON.stringify({
        word: record.word,
        pos: record.pos,
        phonetic: record.phonetic,
        definition: record.definition,
        example: record.example,
        cefrLevel,
        cached: false
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
