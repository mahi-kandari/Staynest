import Listing from '../models/Listing.js';
import Booking from '../models/Booking.js';

// @desc    Get all listings with optional filter, search, and category
// @route   GET /api/listings
// @access  Public
export const getListings = async (req, res) => {
  try {
    const { category, search, minPrice, maxPrice, guests, propertyType, checkIn, checkOut } = req.query;
    let query = {};

    if (category && category !== 'All') {
      if (category === 'Amazing Pools') {
        query.$or = [
          { category },
          { amenities: { $regex: 'pool', $options: 'i' } },
        ];
      } else if (category === 'Mountain Cabins') {
        query.$or = [
          { category },
          { propertyType: { $in: ['Cabin', 'Cottage'] } },
        ];
      } else {
        query.category = category;
      }
    }

    if (propertyType) {
      query.propertyType = propertyType;
    }

    if (guests) {
      query.guests = { $gte: Number(guests) };
    }

    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = Number(minPrice);
      if (maxPrice) query.price.$lte = Number(maxPrice);
    }

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { 'location.city': { $regex: search, $options: 'i' } },
        { 'location.country': { $regex: search, $options: 'i' } },
        { 'location.address': { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    if (checkIn && checkOut) {
      const unavailableListingIds = await Booking.distinct('listing', {
        status: 'confirmed',
        checkIn: { $lt: new Date(checkOut) },
        checkOut: { $gt: new Date(checkIn) },
      });
      query._id = { $nin: unavailableListingIds };
    }

    const listings = await Listing.find(query)
      .populate('host', 'name email avatar')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: listings.length,
      data: listings,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single listing details
// @route   GET /api/listings/:id
// @access  Public
export const getListingById = async (req, res) => {
  try {
    const listing = await Listing.findById(req.params.id).populate('host', 'name email avatar createdAt phone bio');

    if (!listing) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }

    res.json({
      success: true,
      data: listing,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create new listing
// @route   POST /api/listings
// @access  Private (Host/Authenticated user)
export const createListing = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      propertyType,
      address,
      city,
      state,
      country,
      price,
      guests,
      bedrooms,
      beds,
      bathrooms,
      checkInTime,
      checkOutTime,
      amenities,
      images,
    } = req.body;

    let parsedAmenities = amenities;
    if (typeof amenities === 'string') {
      try {
        parsedAmenities = JSON.parse(amenities);
      } catch (e) {
        parsedAmenities = amenities.split(',').map((item) => item.trim());
      }
    }

    let imageList = [];
    if (images) {
      if (Array.isArray(images)) {
        imageList = images;
      } else if (typeof images === 'string') {
        imageList = [images];
      }
    }

    // Handle files uploaded through multer if available
    if (req.files && req.files.length > 0) {
      const uploadedPaths = req.files.map((file) => `/uploads/${file.filename}`);
      imageList = [...imageList, ...uploadedPaths];
    }

    if (imageList.length < 3 || imageList.length > 6) {
      return res.status(400).json({
        success: false,
        message: 'Please provide between 3 and 6 images for your property',
      });
    }

    const listing = await Listing.create({
      title,
      description,
      category: category || 'Trending',
      propertyType: propertyType || 'Entire place',
      location: {
        address: address || '',
        city,
        state: state || '',
        country,
      },
      price: Number(price),
      cleaningFee: 200,
      serviceFee: 300,
      checkInTime: checkInTime || '14:00',
      checkOutTime: checkOutTime || '11:00',
      guests: Number(guests) || 1,
      bedrooms: Number(bedrooms) || 1,
      beds: Number(beds) || 1,
      bathrooms: Number(bathrooms) || 1,
      amenities: parsedAmenities || ['Wifi', 'Kitchen', 'Free parking'],
      images: imageList,
      host: req.user._id,
    });

    res.status(201).json({
      success: true,
      data: listing,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update listing
// @route   PUT /api/listings/:id
// @access  Private (Owner only)
export const updateListing = async (req, res) => {
  try {
    let listing = await Listing.findById(req.params.id);

    if (!listing) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }

    // Verify ownership
    if (listing.host.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to update this listing' });
    }

    const updateData = { ...req.body };

    if (req.body.address || req.body.city || req.body.state || req.body.country) {
      updateData.location = {
        address: req.body.address !== undefined ? req.body.address : listing.location.address,
        city: req.body.city || listing.location.city,
        state: req.body.state !== undefined ? req.body.state : listing.location.state,
        country: req.body.country || listing.location.country,
      };
    }

    if (req.files && req.files.length > 0) {
      const uploadedPaths = req.files.map((file) => `/uploads/${file.filename}`);
      updateData.images = [...(updateData.images || listing.images), ...uploadedPaths];
    }
    if (typeof updateData.images === 'string') {
      updateData.images = [updateData.images];
    }
    if (updateData.images && (updateData.images.length < 3 || updateData.images.length > 6)) {
      return res.status(400).json({ success: false, message: 'A listing must have between 3 and 6 images' });
    }

    listing = await Listing.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });

    res.json({
      success: true,
      data: listing,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete listing
// @route   DELETE /api/listings/:id
// @access  Private (Owner only)
export const deleteListing = async (req, res) => {
  try {
    const listing = await Listing.findById(req.params.id);

    if (!listing) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }

    if (listing.host.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this listing' });
    }

    // Remove any bookings for this listing or cancel them
    await Booking.updateMany({ listing: listing._id }, { status: 'cancelled' });
    await listing.deleteOne();

    res.json({
      success: true,
      message: 'Listing removed successfully',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get current user's hosted listings
// @route   GET /api/listings/user/my-listings
// @access  Private
export const getMyListings = async (req, res) => {
  try {
    const listings = await Listing.find({ host: req.user._id }).sort({ createdAt: -1 });

    // Fetch booking counts for each listing
    const listingsWithStats = await Promise.all(
      listings.map(async (l) => {
        const bookingsCount = await Booking.countDocuments({ listing: l._id, status: 'confirmed' });
        return {
          ...l.toObject(),
          bookingsCount,
        };
      })
    );

    res.json({
      success: true,
      data: listingsWithStats,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
