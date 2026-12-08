import jwt from "jsonwebtoken"
import Item from "../models/Item.js"
import { aiAttributesSchema, analyzeItemImage, createFallbackAiAttributes } from "../agents/intakeAgent.js"
import { generateBlurredThumbnailBuffer, toPublicItemDTO } from "../utils/privacy.js"
import { runPipeline } from "../agents/orchestrator.js"
import { persistUploadedFile } from "../uploads/upload.js"

const getOptionalUserId = (req) => {
  const authHeader = req.header("Authorization")
  if (!authHeader) return null
  const token = authHeader.split(" ")[1]
  if (!token || !process.env.JWT_SECRET) return null
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET)
    return payload?.id || null
  } catch {
    return null
  }
}

const parseSubmittedAiAttributes = (raw) => {
  if (!raw) return null
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw
    const validated = aiAttributesSchema.safeParse(parsed)
    return validated.success ? validated.data : null
  } catch {
    return null
  }
}

// ANALYZE ITEM PHOTO (pre-fill helper)
export const analyzeItemPhoto = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Image file is required" })
    }

    await persistUploadedFile(req.file).catch((persistErr) => {
      console.error("Failed to persist uploaded file:", persistErr.message)
    })

    const aiAttributes = await analyzeItemImage(req.file.path)
    return res.status(200).json({
      image: `/uploads/${req.file.filename}`,
      aiAttributes,
    })
  } catch (error) {
    console.error("Error analyzing item image:", error)
    return res.status(200).json({
      image: req.file ? `/uploads/${req.file.filename}` : "",
      aiAttributes: createFallbackAiAttributes(),
    })
  }
}

// CREATE ITEM
export const createItem = async (req, res) => {
  try {
    const body = req.body || {}
    if (req.file) {
      await persistUploadedFile(req.file).catch((persistErr) => {
        console.error("Failed to persist uploaded file:", persistErr.message)
      })
    }
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : (body.image || "")

    let aiAttributes = parseSubmittedAiAttributes(body.aiAttributes)

    if (req.file && !aiAttributes) {
      try {
        aiAttributes = await analyzeItemImage(req.file.path)
      } catch (aiError) {
        console.error("Intake agent error during createItem:", aiError)
        aiAttributes = createFallbackAiAttributes()
      }
    }

    const rawTitle = typeof body.title === "string" ? body.title.trim() : ""
    const rawDescription = typeof body.description === "string" ? body.description.trim() : ""
    const locationInput = typeof body.locationText === "string"
      ? body.locationText.trim()
      : (typeof body.location === "string" ? body.location.trim() : "")
    const reportedAtInput = typeof body.reportedAt === "string" ? body.reportedAt.trim() : ""

    const resolvedTitle = rawTitle || aiAttributes?.suggestedTitle?.trim() || "Reported Item"
    const resolvedDescription = rawDescription || aiAttributes?.description?.trim() || ""
    const resolvedLocation = locationInput || reportedAtInput
    const resolvedReportedAt = reportedAtInput || locationInput

    const newItem = new Item({
      date: body.date || undefined,
      title: resolvedTitle,
      description: resolvedDescription,
      reportedAt: resolvedReportedAt,
      locationText: resolvedLocation,
      eventTime: body.eventTime || "",
      collectFrom: body.collectFrom || "",
      type: body.type,
      status: body.status || "open",
      privateDetails: body.privateDetails || "",
      contactName: body.contactName || "",
      contactPhone: body.contactPhone || "",
      image: imageUrl,
      ...(aiAttributes ? { aiAttributes } : {}),
      ownerId: req.authUser.id
    })

    const savedItem = await newItem.save()
    const responseItem = savedItem.toObject()
    delete responseItem.privateDetails
    delete responseItem.embedding
    delete responseItem.embeddingText

    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME)
    if (isServerless) {
      await runPipeline(savedItem._id).catch((err) => {
        console.error("[Orchestrator] Serverless pipeline error:", err)
      })
    } else {
      setImmediate(() => {
        runPipeline(savedItem._id).catch((err) => {
          console.error("[Orchestrator] Unhandled async error:", err)
        })
      })
    }

    res.status(201).json(responseItem)
    
  } catch (error) {
    console.error("Error creating item:", error)
    const statusCode = error?.name === "ValidationError" ? 400 : 500
    res.status(statusCode).json({ message: error.message })
  }
}


// GET ALL ITEMS (public - excludes privateDetails)
export const getItems = async (req, res) => {
  try {
    const { type, search, sort, page = 1, limit = 6 } = req.query

    let query = {} 

    if (type) {
      query.type = type
    }

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } }
      ]
    }

    let sortOption = {}
    if (sort === "newest") sortOption.date = -1
    if (sort === "oldest") sortOption.date = 1

    const total = await Item.countDocuments(query)  // total matching items
    const items = await Item.find(query)
      .select("_id image title description type date locationText reportedAt status aiAttributes.category")
      .sort(sortOption)
      .skip((page - 1) * limit)   // skip previous pages
      .limit(Number(limit))        // only return 6
      .lean()

    res.status(200).json({
      items: items.map(toPublicItemDTO),
      total,
      page: Number(page),
      totalPages: Math.ceil(total / limit)
    })

  } catch (error) {
    res.status(500).json({ message: error.message })
  }
}

// GET BLURRED THUMBNAIL (for sensitive items in public views)
export const getItemThumbnail = async (req, res) => {
  try {
    const item = await Item.findById(req.params.id)
    if (!item || !item.image) {
      return res.status(404).json({ message: "Thumbnail not found" })
    }

    const { buffer, contentType } = await generateBlurredThumbnailBuffer(item.image, item._id)
    res.set("Content-Type", contentType)
    res.set("Cache-Control", "public, max-age=3600")
    return res.status(200).send(buffer)
  } catch (error) {
    return res.status(500).json({ message: error.message })
  }
}

// GET ITEM BY ID (public DTO for non-owners; full item for owner)
export const getItemById = async (req, res) => {
  try {

    const item = await Item.findById(req.params.id).select("+privateDetails")

    if (!item) {
      return res.status(404).json({ message: "Item not found" })
    }

    const requesterId = getOptionalUserId(req)
    const isOwner = Boolean(requesterId && item.ownerId.toString() === requesterId)

    if (isOwner) {
      return res.status(200).json({
        ...item.toObject(),
        isOwner: true,
      })
    }

    res.status(200).json(toPublicItemDTO(item))

  } catch (error) {
    res.status(500).json({ message: error.message })
  }
}

export const updateItem = async (req, res) => {
  try {

    const item = await Item.findById(req.params.id)

    if (!item) {
      return res.status(404).json({ message: "Item not found" })
    }

    //  OWNERSHIP CHECK
    if (item.ownerId.toString() !== req.authUser.id) {
      return res.status(403).json({ message: "Not authorized" })
    }

    const updates = { ...(req.body || {}) }
    if (typeof updates.locationText === "string") {
      updates.locationText = updates.locationText.trim()
      updates.reportedAt = updates.locationText
    } else if (typeof updates.reportedAt === "string") {
      updates.reportedAt = updates.reportedAt.trim()
      updates.locationText = updates.reportedAt
    }

    const updatedItem = await Item.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true }
    )

    res.status(200).json(updatedItem)

  } catch (error) {
    res.status(500).json({ message: error.message })
  }
}


export const deleteItem = async (req, res) => {
  try {

    const item = await Item.findById(req.params.id)

    if (!item) {
      return res.status(404).json({ message: "Item not found" })
    }

    // OWNERSHIP CHECK
    if (item.ownerId.toString() !== req.authUser.id) {
      return res.status(403).json({ message: "Not authorized" })
    }

    await item.deleteOne()

    res.status(200).json({ message: "Item deleted" })

  } catch (error) {
    res.status(500).json({ message: error.message })
  }
}

export const getMyItems = async (req, res) => {
  try {
    const items = await Item.find({ ownerId : req.authUser.id }).select("+privateDetails").lean()
    res.status(200).json(items)
  } catch (error) {
    res.status(500).json({ message: error.message })
  }
}