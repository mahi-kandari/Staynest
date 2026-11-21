import mongoose from 'mongoose';

const listingSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Please add a listing title'],
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      required: [true, 'Please add a description of your place'],
    },
    category: {
      type: String,
      required: [true, 'Please select a category'],
      enum: [
        'Hotels',
        'Amazing Pools',
        'Beach Houses',
        'Mountain Cabins',
        'Countryside',
        'Iconic Cities',
        'Homestays',
        'Villas',
        'Apartments',
        'Plantations',
        'Cabins',
        'Beachfront',
        'Cabins',
        'Mansions',
        'Countryside',
        'Iconic Cities',
        'Lakefront',
        'Amazing Pools',
        'Skiing',
        'Trending',
        'Tiny Homes',
        'Islands',
        'Castles',
      ],
      default: 'Trending',
    },
    propertyType: {
      type: String,
      required: [true, 'Please specify property type'],
      enum: ['Entire place', 'Private room', 'Shared room', 'Hotel room', 'Luxury Hotel', 'Beach Resort', 'Business Hotel', 'Mountain Resort', 'Heritage Hotel', 'Nature Resort', 'Boutique Hotel', 'Wellness Hotel', 'Premium Hotel', 'Hill Resort', 'Villa', 'Apartment', 'Cottage', 'Cabin', 'Beach House', 'Homestay'],
      default: 'Entire place',
    },
    location: {
      address: { type: String, default: '' },
      city: { type: String, required: true },
      state: { type: String, default: '' },
      country: { type: String, required: true },
    },
    price: {
      type: Number,
      required: [true, 'Please provide a nightly price'],
      min: [1, 'Price must be at least 1'],
    },
    cleaningFee: { type: Number, default: 200 },
    serviceFee: { type: Number, default: 300 },
    checkInTime: { type: String, default: '14:00' },
    checkOutTime: { type: String, default: '11:00' },
    guests: {
      type: Number,
      required: [true, 'Specify maximum guest capacity'],
      min: 1,
      default: 2,
    },
    bedrooms: {
      type: Number,
      default: 1,
    },
    beds: {
      type: Number,
      default: 1,
    },
    bathrooms: {
      type: Number,
      default: 1,
    },
    amenities: {
      type: [String],
      default: ['Wifi', 'Kitchen', 'Free parking'],
    },
    images: {
      type: [String],
      required: [true, 'Provide at least one image URL'],
      validate: {
        validator: function (v) {
          return Array.isArray(v) && v.length > 0;
        },
        message: 'A listing must have at least one image',
      },
    },
    host: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    rating: {
      type: Number,
      default: 0,
    },
    reviewCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

listingSchema.index({ 'location.city': 'text', 'location.country': 'text', title: 'text', description: 'text' });

const Listing = mongoose.model('Listing', listingSchema);
export default Listing;
