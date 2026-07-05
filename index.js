const express = require("express");
const cors = require("cors");
require('dotenv').config();
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const app = express();
const port = 3000;

const jwt = require('jsonwebtoken');



const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const decoded = Buffer.from(process.env.FIREBASE_SERVICE_KEY
  , "base64").toString("utf8");
const serviceAccount = JSON.parse(decoded);

initializeApp({ credential: cert(serviceAccount) });


// old now work this code :
// const admin = require("firebase-admin");
// admin.initializeApp({
//   credential: admin.cert(serviceAccount)
// });


// console.log('admin',admin)
// console.log('serviceAccout',serviceAccount)


const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

app.use(cors());
app.use(express.json());


const logger = (req, res, next) => {
  console.log('logger info is this middleware 1');
  next();
}

// const verifyFirebaseToken = async (req, res, next) => {
//   if(!req.headers.authorization){
//     return res.status(401).send({message: 'unauthorizad access'})
//   }
//   const token = req.headers.authorization.split(" ")[1];
//   if(!token){
//     return res.status(401).send({message: 'unauthorizad access'})
//   }
//   try {
//       const userInfo = await getAuth().verifyIdToken(token);
//       req.token_email = userInfo.email;
//       console.log('after token validation',userInfo)
//       next();
//   }
//   catch{
//       return res.status(401).send({message: 'unauthorizad access'})
//   }

// }

const verifyFireBaseToken = async (req, res, next) => {
  const authorization = req.headers.authorization;
  if(!authorization){
    return res.status(401).send({message: 'unauthorizad access'})
  }

  const token = authorization.split(' ')[1];
  if(!token){
    return res.status(401).send({message: 'unauthorizad access'})
  }
  
  try {
    const decoded = await getAuth().verifyIdToken(token);
    console.log('inside token', decoded)
    req.token_email = decoded.email;
    next();
  }
  catch {
    return res.status(401).send({message: 'unauthorizad access'})
  }

}


const verifyJWTToken = async (req, res, next) => {
  console.log('in middleware',req.headers);
  const authorization = req.headers.authorization;
  if(!authorization){
    return res.status(401).send({message: 'unauthorized access'})
  }
  const token = authorization.split(' ')[1];
  if(!token){
    return res.status(401).send({message: 'unauthorized access'})
  }

  jwt.verify(token, process.env.JWT_SECRET , async (error, decoded) =>{
    if(error){
      return res.status(401).send({message: 'unauthorized access'})     
    }
    // put it in the right place
    console.log('after decoded', decoded);
    req.token_email = decoded.email;
    next();
  })
}

// const uri = "mongodb+srv://simpleDBUser:KKO2QYrmzBkP1fut@cluster0.0uy2doe.mongodb.net/?appName=Cluster0";
// const uri = 'mongodb://localhost:27017';
// const uri ="mongodb+srv://smartDBUser:fObbuMt0TeEMl9UG@cluster0.0uy2doe.mongodb.net/?appName=Cluster0";

const uri =`mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.0uy2doe.mongodb.net/?appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function connectDB() {
  try {
    await client.connect();

    const db = client.db("products");
    const producesCollection = db.collection("productsDB");
    const bidsCollection = db.collection("bids");
    const usersCollection = db.collection("users");



    // jwt APIS
    app.post('/getToken', async(req,res)=> {
      const loggedUser = req.body;
      const token = jwt.sign( loggedUser , process.env.JWT_SECRET , {expiresIn: '3h'});
      res.send({ token: token})
    })



    app.post("/users", async (req, res) => {
      const newUser = req.body;
      const email = req.body.email;
      const qeury = { email: email };
      const existingUser = await usersCollection.findOne(qeury);
      if (existingUser) {
        res.send({
          message: "user alrady exists. do not need to insert again",
        });
      } else {
        const result = await usersCollection.insertOne(newUser);
        res.send(result);
      }
    });

    app.get("/products", async (req, res) => {
      // const projectFields = { _id: 0, title : 1, price_max: 1, image: 1 };
      // const cursor = producesCollection.find().sort({price_min : -1}).limit(3).skip(2).project(projectFields);
      console.log(req.query);
      const email = req.query.email;
      const query = {};
      if (email) {
        query.email = email;
      }

      const cursor = producesCollection.find(query);
      const result = await cursor.toArray();
      res.send(result);
    });

    app.get("/latest-products", async (req, res) => {
      const cursor = producesCollection.find().sort({ created_at: -1 }).limit(6);
      const result = await cursor.toArray();
      res.send(result);
    });

    app.get("/products/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: id };
      const result = await producesCollection.findOne(query);
      res.send(result);
    });

    app.post("/products",verifyFireBaseToken, async (req, res) => {
      // console.log(req.headers)
      const newUser = req.body;
      const result = await producesCollection.insertOne(newUser);
      res.send(result);
    });

    app.patch("/products/:id", async (req, res) => {
      const id = req.params.id;
      const updateProduct = req.body;
      const query = { _id: new ObjectId(id) };
      const update = {
        $set: {
          name: updateProduct.name,
          price: updateProduct.price,
        },
      };
      const result = await producesCollection.updateOne(query, update);
      res.send(result);
    });

    app.delete("/products/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await producesCollection.deleteOne(query);
      res.send(result);
    });

    app.get('/bids',verifyFireBaseToken, async (req, res) => {
      // console.log('header Token', req.headers)
      const email = req.query.email;
      const query = {};
      if(email){
        query.buyer_email = email;
        if(email !== req.token_email){
          return res.status(403).send({message: 'forbidden access'})
        }
      };

      // verify user have access to see this data
      if(email !== req.token_email){
        return res.status(403).send({message: 'forbidden access'})
      }

      const cursor = bidsCollection.find(query);
      const result = await cursor.toArray();
      res.send(result);

    })

    // bids related apis with firebase token verify
    // app.get("/bids",logger,verifyFirebaseToken, async (req, res) => {
    //   console.log('headers', req)
    //   // console.log('This is for bids apis',logger)
    //   const email = req.query.email;
    //   const query = {};
    //   if (email) {
    //     if(email !== req.token_email){
    //       return res.status(403).send({message: 'tui sala haker tor access nai'})
    //     }
    //     query.buyer_email = email;
    //   }

    //   const cursor = bidsCollection.find(query);
    //   const result = await cursor.toArray();
    //   res.send(result);
    // });

    app.get("/products/bids/:productID",verifyFirebaseToken, async (req, res) => {
      const productID = req.params.productID;
      const query = { productId: productID };
      const cursor = bidsCollection.find(query).sort({ bid_price: 1 });
      const result = await cursor.toArray();
      res.send(result);
    });

    // app.get('/bids', async(req, res) => {
    //   const query = {};
    //   if(query.email){
    //     query.buyer_email = email;
    //   }

    //   const cursor = bidsCollection.find(query);
    //   const result = await cursor.toArray();
    //   res.send(result)
    // })
      
    app.post("/bids", async (req, res) => {
      const newBids = req.body;
      const result = await bidsCollection.insertOne(newBids);
      res.send(result);
    });

    app.delete("/bids/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await bidsCollection.deleteOne(query);
      res.send(result);
    });

    // await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully conncted to MongoDB");
  } finally {
  }
}

connectDB().catch(console.dir);

app.get("/", (req, res) => {
  res.send("Smart Deals Server is running");
});

app.listen(port, () => {
  console.log(`Smart Deals server is running on port : ${port}`);
});
