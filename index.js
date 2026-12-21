const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
require('dotenv').config();
const cookieParser = require('cookie-parser');
const { MongoClient, ObjectId } = require("mongodb");
const app = express();
const port = process.env.PORT || 5000;

app.use(cors({
    origin: [
        'http://localhost:5173',
        'https://group-study-cfa1e.web.app',
        'https://group-study-cfa1e.firebaseapp.com',
    ],
    credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

// Middleware
const logger = async (req, res, next) => {
    next();
}

const verifyToken = (req, res, next) => {
    const token = req.cookies.token;
    if (!token) {
        return res.status(401).send({ message: 'not authorized' });
    }
    jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, decoded) => {
        // error
        if (err) {
            console.log(err);
            return res.status(401).send({ message: 'unauthorized' });
        }
        // if the token is valid then it will be in decoded
        req.user = decoded;
        next();
    });
}

// MongoDB

const client = new MongoClient(process.env.MONGO_URI);

async function connectToMongoDB() {
    try {
        await client.connect();
        console.log("You successfully connected to MongoDB!");

        const studyGroupDB = client.db("studyGroupDB");
        const userCollection = studyGroupDB.collection("users");
        const assignmentCollection = studyGroupDB.collection("assignments");
        const submittedAssignmentCollection = studyGroupDB.collection("submittedAssignments");

        // Auth related API
        app.post("/jwt", logger, async (req, res) => {
            const user = req.body;
            const token = jwt.sign(user, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '1h' });
            res
                .cookie('token', token, {
                    httpOnly: true,
                    secure: false,
                    sameSite: 'lax'
                })
                .send({ success: true });
        });
        //Logout user/ Clear cookie
        app.post('/logout', async (req, res) => {
            res
                .clearCookie('token', { maxAge: 0, secure: true, sameSite: 'none' })
                .send({ success: true });
        });

        // Inserting user data to mongodb
        app.post("/users", async (req, res) => {
            const user = req.body;
            const result = userCollection.insertOne(user);
            res.send(result);
        })

        // Getting user data from database
        app.get("/users", async (req, res) => {
            const users = await userCollection.find().toArray();
            res.send(users);
        })

        // Inserting assignment data to database (mongodb)
        app.post("/assignment", async (req, res) => {
            const assignment = req.body;
            const result = await assignmentCollection.insertOne(assignment);
            res.send(result);
        })

        // Inserting submitted assignment data to database
        app.post("/submit-assignment", async (req, res) => {
            const submittedAssignment = req.body;
            const result = await submittedAssignmentCollection.insertOne(submittedAssignment);
            res.send(result);
        })

        // getting submitted assignment data
        app.get("/submitted-assignment", async (req, res) => {
            const submittedAssignment = await submittedAssignmentCollection.find().toArray();
            res.send(submittedAssignment);
        })

        // Getting assignment data from database
        app.get("/assignment", async (req, res) => {
            const assignments = await assignmentCollection.find().toArray();
            res.send(assignments);
        })

        // Getting a specific assignment data from database using id
        app.get("/assignment/:id", async (req, res) => {
            const id = req.params.id;
            if (!ObjectId.isValid(id)) {
                return res.status(400).send({ message: 'Invalid ID' })
            }
            const query = { _id: new ObjectId(id) };
            const result = await assignmentCollection.findOne(query);
            res.send(result);
        })

        // Getting specific users assignments data from database using email
        app.get("/my-assignment", logger, verifyToken, async (req, res) => {
            const email = req.query.email;
            if (!email) {
                return res.status(400).send({ message: 'Email is required' });
            }
            const query = { email: email }
            const result = await assignmentCollection.find(query).toArray();
            res.send(result);
        })

        app.delete("/assignment/:id", logger, verifyToken, async (req, res) => {
            const id = req.params.id;
            if (!ObjectId.isValid(id)) {
                return res.status(400).send({ message: "Invalid ID" });
            }
            const query = { _id: new ObjectId(id) };
            const existing = await assignmentCollection.findOne(query);
            if (!existing) {
                return res.status(404).send({ message: "Assignment not found" });
            }
            if (existing.email !== req.user.email) {
                return res.status(403).send({ message: "forbidden access" });
            }
            const result = await assignmentCollection.deleteOne(query);
            res.send(result);
        });

        // Update a specific assignment
        app.put("/assignment-update/:id", logger, verifyToken, async (req, res) => {
            const filter = { _id: new ObjectId(req.params.id) };
            const assignment = req.body;
            const updatedAssignment = {
                $set: {
                    title: assignment.title,
                    description: assignment.description,
                    marks: assignment.marks,
                    difficulty: assignment.difficulty,
                    dueDate: assignment.dueDate,
                    submissionUrl: assignment.submissionUrl,
                    thumbnailUrl: assignment.thumbnailUrl,
                }
            }
            const result = await assignmentCollection.updateOne(filter, updatedAssignment, { upsert: true });
            res.send(result);
        })


        return client;
    } catch (err) {
        console.dir(err);
    }
}
connectToMongoDB();

app.get("/", (req, res) => {
    res.send("<h1>Study group server is running!</h1>");
})

app.listen(port, () => {
    console.log(`Study group server is running on port ${port}`);
})

module.exports = app;