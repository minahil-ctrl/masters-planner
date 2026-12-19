# Masters Planner

A private planner. The page in this repository is encrypted: it opens only with its passphrase, and nothing readable about the plan is stored here.

## How it stays private

- `index.html` holds the planner encrypted with AES-256-GCM. The key is wrapped with a passphrase (PBKDF2-SHA-256, 600,000 rounds), so the page cannot be read without it.
- The readable source and the key file live in `private/`, which is git-ignored and never pushed.
- Progress you record (statuses, tasks, applications, documents and so on) is saved in the browser on your own device. Use **Back up my data** to keep a copy, and **Restore** to move it to another device.
- **Lock** forgets the passphrase on that device.
- Campus photos you upload are resized and kept in the browser on your own device (IndexedDB). They are included in **Back up my data**, so **Restore** brings them back on another device.

## Update the page

```
node build.mjs
```

## Change the passphrase

```
node set-passphrase.mjs
```
