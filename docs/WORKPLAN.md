# Work plan

How each unattended work session runs, and what is left for v1. The Notion board
"Ektai tasks" shows the same tasks to the owner.

## Rules

1. One task per session. Take the first unticked one below that is not waiting on the owner.
2. Work on a branch named `task-<number>-<short-name>`, never directly on `main`.
3. Before opening the pull request: `cd app && npm run typecheck && npm test`, and
   `npx expo export --platform android` must succeed. New logic needs a test.
4. Review your own diff as a separate step, as QA: look for bugs, not style. Fix them.
5. Merge only when the GitHub checks pass. If they still fail after three tries, leave the
   pull request open, write what is wrong in it, and stop.
6. In the same pull request, tick the task here and add one line to the log.
7. This repository is public. Never commit keys, personal names, email addresses or
   anything from outside this folder.
8. Do not spend money, create accounts, submit forms, or deploy anything. Leave those for
   the owner under "Waiting on the owner".

## To do

- [x] 6 Free AI server (`server/`): a small Cloudflare Worker that takes `{messages}` and
      answers in the chat completions format. Holds the OpenRouter key as a secret, tries the
      next free model when one is busy, limits each phone to a set number of questions a day,
      caps request size, and stores no messages. Tests run locally; no deploying.
- [x] 11 Voice questions: a microphone button on the chat screen when the message box is
      empty, in English and Hindi, as in the approved design.
- [x] 12 Report a wrong answer: a flag on each answer that opens an email with the text filled
      in for the person to review and send. Hidden until `EXPO_PUBLIC_REPORT_EMAIL` is set.
- [x] 9 Choosing the model: easy questions go to a fast model, hard ones to a stronger one,
      for each provider with an own key. The free server still uses one list for both.
- [x] 13 Quality pass: long chats, no internet, very long messages, large text, Hindi
      layout, screen reader labels. Fix what is found.
- [x] 14 Drafts of the Play Store listing and privacy policy, in `docs/`.

## Waiting on the owner

- Try the APK on a real phone.
- Free hosting account for the server, then deploy it and set `EXPO_PUBLIC_FREE_URL`.
- Company name and website for the ChatGPT sign-in form.
- An email address for reports of wrong answers.
- Play Store account, and a lawyer's check of the name.

## Log

- 2026-12-31: chat, memory, settings, own API key, automatic checks.
- 2026-12-31: free AI server, tested locally with stand-in models; not deployed.
- 2026-12-31: voice questions (not yet tried on a phone); answers shown as plain text; Hinglish
  questions get Hinglish answers.
- 2026-12-31: report button.
- 2026-12-31: easy and hard questions go to different models (own keys not tried yet).
- 2026-12-31: unused permissions removed; store listing and privacy policy drafts.
- 2027-01-01: quality pass: long links no longer hide text, slow answers are told apart from no
  internet, edits made while an answer is on its way are kept, long answers can be read aloud,
  and every pull request now runs the APK on two Android emulators.
- 2027-01-01: app icon, store icon and banner, and a one-page website in `site/` (not online).
