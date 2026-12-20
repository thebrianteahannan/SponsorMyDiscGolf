# Sponsor My Disc Golf

A prototype site where disc golfers publish sponsor-ready profiles and sponsors can browse, evaluate, and contact them.

## What you can do

- Browse and filter player profiles
- Open a public profile with rating, schedule, accomplishments, videos, and socials
- Send a contact inquiry
- Create a profile, which also creates a login
- Log back in to edit a profile and read messages
- See featured up-and-coming players

Accounts, profiles, sessions, and messages are saved in the browser with `localStorage`. This is demo auth, not a production login system.

## Run locally

```bash
docker compose up --build
```

Open [http://localhost:3001](http://localhost:3001). The site and PDGA scraper run in Docker and start automatically when this computer starts.
