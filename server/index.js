import express from 'express';
import cors from 'cors';
import { StreamChat } from 'stream-chat';
import {v4 as uuidv4} from "uuid";
import bcrypt from "bcrypt";
import 'dotenv/config';
import {addUser, getUser} from './userStore.js';

const app = express();
app.use(cors());
app.use(express.json());
const api_key = process.env.API_KEY;
const api_secret = process.env.API_SECRET;
const serverClient = StreamChat.getInstance(api_key, api_secret);
const PORT = process.env.PORT || 3001;

const isFilled = (value) => typeof value === "string" && value !== "";

const findStreamUser = async (username) => {
    const {users} = await serverClient.queryUsers({name: username});
    return users[0];
};

// Accounts created before userStore existed kept their hash on the Stream user.
// Once the password checks out, move the hash here and delete it from Stream.
const loginLegacyUser = async (username, password) => {
    const streamUser = await findStreamUser(username);
    if (!streamUser?.hashedPassword) return;
    const {id: userId, firstName, lastName, hashedPassword} = streamUser;
    if (!await bcrypt.compare(password, hashedPassword)) return;
    const user = {userId, firstName, lastName, hashedPassword};
    addUser(username, user);
    await serverClient.partialUpdateUser({id: userId, unset: ["hashedPassword"]});
    return user;
};

app.post("/signup", async (req, res) => {
    try {
        const {firstName, lastName, username, password} = req.body;
        if (!isFilled(username) || !isFilled(password)) {
            return res.status(400).json({message: "Username and password are required"});
        }
        const userId = uuidv4();
        const hashedPassword = await bcrypt.hash(password, 10);
        const taken = getUser(username) || await findStreamUser(username);
        if (taken || !addUser(username, {userId, firstName, lastName, hashedPassword})) {
            return res.status(409).json({message: "Username is already taken"});
        }
        const token = serverClient.createToken(userId);
        res.json({token, userId, firstName, lastName, username});
    } catch (error) {
        console.error("Signup failed:", error.message);
        res.status(500).json({message: "Could not sign up"});
    }
});

app.post("/login", async (req, res) => {
    try {
        const {username, password} = req.body;
        if (!isFilled(username) || !isFilled(password)) {
            return res.status(400).json({message: "Username and password are required"});
        }
        let user = getUser(username);
        if (!user) {
            user = await loginLegacyUser(username, password);
        } else if (!await bcrypt.compare(password, user.hashedPassword)) {
            user = undefined;
        }
        if (!user) {
            return res.status(401).json({message: "Invalid username or password"});
        }
        const {userId, firstName, lastName} = user;
        const token = serverClient.createToken(userId);
        res.json({token, firstName, lastName, username, userId});
    } catch (error) {
        console.error("Login failed:", error.message);
        res.status(500).json({message: "Could not log in"});
    }
});

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});