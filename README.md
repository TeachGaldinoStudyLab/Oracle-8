# Oracle 8

One English word and definition a day revealed through a Magic 8-Ball interface, created by Teach Galdino Study Lab.

## Files
- `index.html` - Page structure and Magic 8-Ball stage
- `styles.css` - Visual styling and animations
- `app.js` - Daily word reveal, midnight countdown, shake detection, and text-to-speech playback with 2-second pauses
- `dictionary.html` & `dictionary.js` - Separate student personal dictionary page linked from the main header
- `quiz.html` & `quiz.js` - Vocabulary quiz page using saved student dictionary words and daily words
- CEFR level selector (`A1`–`C2`) on the daily orb page with per-level daily word tracking and AI payload support
- `supabase/functions/generate-word/index.ts` - CEFR-aware AI word generator with `${dateKey}::${cefrLevel}` cache key and response
