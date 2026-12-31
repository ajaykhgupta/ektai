# Ektai

One simple AI chat that never ends and remembers how you like your answers. Made for
people who are not comfortable with technology, in English and Hindi. Android first.

## Run it

```sh
cd app
npm install
npm run web        # in a browser
npm run typecheck && npm test
```

## How it works

- `app/src/core/prompt.ts` picks what to send: the rules, what we remember, the newest
  messages and older ones on the same subject. That is why the chat never fills up.
- `app/src/core/memory.ts` reads the notes the AI adds to a reply and stores them. The
  person can change or delete them on the "What I know about you" page.
- `app/src/core/providers.ts` talks to Claude, OpenAI, DeepSeek and OpenRouter with the
  person's own API key, which stays in the phone's encrypted store.
- The free AI needs a small server that is not built yet. Set `EXPO_PUBLIC_FREE_URL` to
  its address; it must accept `{messages}` and answer in the chat completions format.

`model-test/` compares free models on real Hindi and Hinglish questions.
