import Item from "../models/Item.js"

// CREATE ITEM
export const createItem = async (req, res) => {
  try {
    const newItem = new Item({
  ...req.body,
  ownerId: req.authUser.id
})

    const savedItem = await newItem.save()
    res.status(201).json(savedItem)
    
  } catch (error) {
    console.error("Error creating item:", error)
    res.status(500).json({ message: error.message })
  }
}


// GET ALL ITEMS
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
      .sort(sortOption)
      .skip((page - 1) * limit)   // skip previous pages
      .limit(Number(limit))        // only return 6

    res.status(200).json({
      items,
      total,
      page: Number(page),
      totalPages: Math.ceil(total / limit)
    })

  } catch (error) {
    res.status(500).json({ message: error.message })
  }
}
// GET ITEM BY ID
export const getItemById = async (req, res) => {
  try {

    const item = await Item.findById(req.params.id)

    if (!item) {
      return res.status(404).json({ message: "Item not found" })
    }

    res.status(200).json(item)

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

    const updatedItem = await Item.findByIdAndUpdate(
      req.params.id,
      req.body,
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
    const items = await Item.find({ ownerId : req.authUser.id })
    res.status(200).json(items)
  } catch (error) {
    res.status(500).json({ message: error.message })
  }
}