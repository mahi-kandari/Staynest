import Booking from '../models/Booking.js';
import Listing from '../models/Listing.js';

// @desc    Create a new booking with date availability validation
// @route   POST /api/bookings
// @access  Private
export const createBooking = async (req, res) => {
  try {
    const { listingId, checkIn, checkOut, guestsCount } = req.body;

    if (!listingId || !checkIn || !checkOut) {
      return res.status(400).json({ success: false, message: 'Please provide listing ID, check-in, and check-out dates' });
    }

    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);

    if (checkInDate >= checkOutDate) {
      return res.status(400).json({ success: false, message: 'Check-out date must be after check-in date' });
    }

    const listing = await Listing.findById(listingId);
    if (!listing) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }

    if (listing.host.toString() === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot book your own property listing' });
    }

    // Availability validation check: ensure no overlapping confirmed bookings
    const overlappingBooking = await Booking.findOne({
      listing: listingId,
      status: 'confirmed',
      $or: [
        {
          checkIn: { $lt: checkOutDate },
          checkOut: { $gt: checkInDate },
        },
      ],
    });

    if (overlappingBooking) {
      return res.status(400).json({
        success: false,
        message: 'The requested dates are unavailable. Please select different dates.',
      });
    }

    // Calculate total nights and price
    const diffTime = Math.abs(checkOutDate - checkInDate);
    const totalNights = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const cleaningFee = listing.cleaningFee ?? 0;
    const serviceFee = listing.serviceFee ?? 0;
    const totalPrice = totalNights * listing.price + cleaningFee + serviceFee;

    const booking = await Booking.create({
      listing: listingId,
      user: req.user._id,
      checkIn: checkInDate,
      checkOut: checkOutDate,
      totalNights,
      nightlyPrice: listing.price,
      cleaningFee,
      serviceFee,
      totalPrice,
      guestsCount: guestsCount || 1,
      status: 'confirmed',
      paymentStatus: 'paid',
    });

    const populatedBooking = await Booking.findById(booking._id).populate('listing');

    res.status(201).json({
      success: true,
      data: populatedBooking,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get user's bookings (Trips)
// @route   GET /api/bookings/my-bookings
// @access  Private
export const getMyBookings = async (req, res) => {
  try {
    const bookings = await Booking.find({ user: req.user._id })
      .populate({
        path: 'listing',
        populate: { path: 'host', select: 'name email avatar' },
      })
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: bookings,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get bookings for listings owned by the logged-in host
// @route   GET /api/bookings/host-reservations
// @access  Private
export const getHostReservations = async (req, res) => {
  try {
    // Find all listings hosted by current user
    const myListings = await Listing.find({ host: req.user._id }).select('_id');
    const listingIds = myListings.map((l) => l._id);

    const reservations = await Booking.find({ listing: { $in: listingIds } })
      .populate('listing')
      .populate('user', 'name email avatar')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: reservations,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cancel a booking
// @route   PUT /api/bookings/:id/cancel
// @access  Private
export const cancelBooking = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    if (booking.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to cancel this reservation' });
    }

    booking.status = 'cancelled';
    booking.paymentStatus = 'refunded';
    await booking.save();

    res.json({
      success: true,
      message: 'Reservation cancelled successfully',
      data: booking,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Check dates availability for a listing
// @route   GET /api/bookings/check-availability/:listingId
// @access  Public
export const checkAvailability = async (req, res) => {
  try {
    const { listingId } = req.params;
    const { checkIn, checkOut } = req.query;

    if (!checkIn || !checkOut) {
      // Return list of all booked date ranges for calendar blocking
      const activeBookings = await Booking.find({
        listing: listingId,
        status: 'confirmed',
        checkOut: { $gte: new Date() },
      }).select('checkIn checkOut');

      return res.json({
        success: true,
        data: activeBookings,
      });
    }

    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);

    const collision = await Booking.findOne({
      listing: listingId,
      status: 'confirmed',
      $or: [
        {
          checkIn: { $lt: checkOutDate },
          checkOut: { $gt: checkInDate },
        },
      ],
    });

    res.json({
      success: true,
      isAvailable: !collision,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
