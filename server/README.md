# Free AI server

A Cloudflare Worker that answers for people who have no AI account of their own.

To put it online (needs a free Cloudflare account):

```sh
npx wrangler login
npx wrangler d1 create ektai-free            # copy the id into wrangler.toml
npx wrangler d1 execute ektai-free --remote --file schema.sql
npx wrangler secret put OPENROUTER_KEY       # paste the key when asked
npx wrangler secret put SALT                 # any long random text
npx wrangler deploy
```

Then build the app with `EXPO_PUBLIC_FREE_URL` set to the address it prints.
