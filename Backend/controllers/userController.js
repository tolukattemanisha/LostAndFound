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

    const user = new User({
      name,
      email,
      password: hashedPassword,
    });

    await user.save();

    res.json({
      message: "User created successfully",
      user: { name, email },
    });

  } catch (error) {
    res.status(500).json({ message: "Error creating user" });
  }
};

export const loginUser = async (req, res) => {
  try {
    let { email, password } = req.body
    email = email.trim().toLowerCase()

    const user = await User.findOne({ email })

    if (!user) {
      return res.status(400).json({ message: "User not found" })
    }

    const isMatch = await bcrypt.compare(password, user.password)

    if (!isMatch) {
      return res.status(400).json({ message: "Invalid password" })
    }

   const token = jwt.sign(
  { id: user._id, role: user.role },
  process.env.JWT_SECRET,
  { expiresIn: "1h" }
)
console.log("JWT SECRET:", process.env.JWT_SECRET)
console.log("TOKEN CREATED:", token)

res.status(200).json({
  message: "Login successful",
  token,
  user: { 
    id: user._id, 
    name: user.name, 
    email: user.email, 
    role: user.role 
  }
})

  } catch (error) {
    console.error("🔥 LOGIN ERROR:", error)
    res.status(500).json({ message: error.message })
  }
}