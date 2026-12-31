# Free model test

30 real Hindi, Hinglish and English questions, asked to 4 free OpenRouter models.

1. Save the key in the Mac Keychain. The command asks for it and hides what you type:
   `security add-generic-password -U -a "$USER" -s openrouter-key -w`
2. `python3 run.py`: 40 requests, inside the free limit of 50 a day.
3. Next day, `python3 run.py --stage 2`. Its 80 requests need two days on the free
   limit; run it again to finish the rest.

Read `results/report.md`. The automatic checks cover length, script and a few facts.
A person still has to judge whether each answer is right, safe and easy to follow.
