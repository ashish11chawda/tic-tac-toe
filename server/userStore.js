// Server-only account records, keyed by username. Password hashes stay here:
// anything stored on a Stream user can be read by other chat clients.
import fs from 'fs';
import {fileURLToPath} from 'url';

const USERS_FILE = process.env.USERS_FILE || fileURLToPath(new URL('./users.json', import.meta.url));

const users = new Map(
    fs.existsSync(USERS_FILE) ? Object.entries(JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'))) : []
);

export const getUser = (username) => users.get(username);

// Synchronous, so two simultaneous signups can't both claim a username.
// Returns false if the username is already taken.
export function addUser(username, user) {
    if (users.has(username)) return false;
    const next = new Map(users).set(username, user);
    const tmpFile = `${USERS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(Object.fromEntries(next), null, 2), {mode: 0o600});
    fs.renameSync(tmpFile, USERS_FILE);
    users.set(username, user);
    return true;
}
