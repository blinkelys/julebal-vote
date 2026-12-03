# Juleball voting
## Tech stack
- Vite vue ts tailwind axios
- Express ts
- Mongo db
- docker nginx proxmox

## Idea
An app where we fetch a list of songs from an open free api, people can come in and vote every 10 minutes, three votes each, cant vote for the same song twice. They can no see what songs have been voted for before.

App requires no signup or login, store cooldown in local browser or something.

### Admin panel
Login with static email password (ill fill them in), shows a list of all songs voted for. In order from oldest to newest. If a song has multiple votes, show amount.