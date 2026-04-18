const express = require('express');
const cors = require('cors');
const Razorpay = require('razorpay');
require('dotenv').config();

const path = require('path');
const app = express();
app.use(cors());
app.use(express.json());

// Serve the frontend web app directly from Node.js
app.use(express.static(path.join(__dirname, 'public')));

// Explicitly send index.html if the browser struggles to find it
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Initialize Razorpay with secret keys from .env
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_SECRET
});

// Endpoint to create a Razorpay Order ID securely on the backend
app.post('/api/create-order', async (req, res) => {
  try {
    const { amountInRupees } = req.body;
    
    const options = {
      amount: amountInRupees * 100, // Razorpay takes amount in paise (Rupees * 100)
      currency: "INR",
      receipt: "receipt_" + Date.now(),
    };

    const order = await razorpay.orders.create(options);
    if (!order) return res.status(500).send("Some error occured");

    res.json(order);
  } catch (error) {
    console.log(error);
    res.status(500).send(error);
  }
});

// Endpoint to send the public key ID to the frontend widget
app.get('/api/get-key', (req, res) => {
  res.json({ key: process.env.RAZORPAY_KEY_ID });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 VOLTAIR Backend securely running on port ${PORT}`));

module.exports = app;
