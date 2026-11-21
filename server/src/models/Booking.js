import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema(
  {
    listing: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Listing',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    checkIn: {
      type: Date,
      required: [true, 'Please provide check-in date'],
    },
    checkOut: {
      type: Date,
      required: [true, 'Please provide check-out date'],
    },
    totalNights: {
      type: Number,
      required: true,
      min: 1,
    },
    nightlyPrice: {
      type: Number,
      required: true,
    },
    cleaningFee: {
      type: Number,
      default: 40,
    },
    serviceFee: {
      type: Number,
      default: 25,
    },
    totalPrice: {
      type: Number,
      required: true,
    },
    guestsCount: {
      type: Number,
      required: true,
      default: 1,
    },
    status: {
      type: String,
      enum: ['confirmed', 'cancelled', 'completed'],
      default: 'confirmed',
    },
    paymentStatus: {
      type: String,
      enum: ['paid', 'pending', 'refunded'],
      default: 'paid',
    },
  },
  {
    timestamps: true,
  }
);

const Booking = mongoose.model('Booking', bookingSchema);
export default Booking;
