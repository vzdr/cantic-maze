# In front of an app you don't touch

The container `maze` stands between nginx and the shop. See `compose.yaml`.

1. `docker compose up`
2. Open http://127.0.0.1:4001 (without) and http://127.0.0.1:4002 (with). Sign in in one of them.
3. In a second terminal: `curl -b session=demo http://127.0.0.1:{4001,4002}/account`. Both show the account.
4. Look for something that isn't yours: `curl -b session=demo http://127.0.0.1:{4001,4002}/.env`
5. The line from step 3 again. 4001 shows the account. 4002 says "Sign in first."

curl is locked out of 4002. Your browser is still signed in. `docker compose down` ends it and removes the containers.
