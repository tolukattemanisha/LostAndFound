import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const createUser = async (req, res) => {
  try {
    let { name, email, password } = req.body;

    email = email.trim().toLowerCase();

    if (!password || password.length < 6) {
      return res.status(400).json({ message: "Password too weak" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "Email already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({ //newly created, not fetched from db
      name,
      email,
      password: hashedPassword,
    });

    await newUser.save(); //{_id autogen,name,email,hashhed pass}

    res.json({
      message: "User created successfully",
      createdUser: { name, email },
    });

  } catch (error) {
    res.status(500).json({ message: "Error creating user" });
  }
};

export const loginUser = async (req, res) => {
  try {
    let { email, password } = req.body
    email = email.trim().toLowerCase()

    const dbUser = await User.findOne({ email })

    if (!dbUser) {
      return res.status(400).json({ message: "User not found" })
    }

    const isMatch = await bcrypt.compare(password, dbUser.password)

    if (!isMatch) {
      return res.status(400).json({ message: "Invalid password" })
    }

   const token = jwt.sign({ id: dbUser._id, role: dbUser.role},process.env.JWT_SECRET,{ expiresIn: "1h" })
   console.log("JWT SECRET:", process.env.JWT_SECRET)
   console.log("TOKEN CREATED:", token)

    res.status(200).json({
      message: "Login successful",
      token,
      loggedInUser : { 
        id: dbUser._id, 
        name: dbUser.name, 
        email: dbUser.email, 
        role: dbUser.role 
      }
    })

  } catch (error) {
    console.error("LOGIN ERROR:", error)
    res.status(500).json({ message: error.message })
  }
}