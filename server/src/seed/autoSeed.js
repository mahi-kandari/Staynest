import User from '../models/User.js';
import Listing from '../models/Listing.js';
import Booking from '../models/Booking.js';

export const autoSeed = async () => {
  if (await User.countDocuments()) return;

  const hosts = await User.create([
    { name: 'Royal Heritage Hospitality', email: 'royal@staynest.in', password: 'password123', role: 'host', avatar: 'https://api.dicebear.com/7.x/initials/svg?seed=Royal' },
    { name: 'Staynest India Hotels', email: 'hotels@staynest.in', password: 'password123', role: 'host', avatar: 'https://api.dicebear.com/7.x/initials/svg?seed=Hotels' },
  ]);
  await User.create({ name: 'Sarah Jenkins', email: 'sarah@example.com', password: 'password123', role: 'guest', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah' });

  const hotels = [
    ['Royal Amber Palace Hotel', 'Luxury Hotel', 'Jaipur', 'Rajasthan', 'A luxurious heritage-inspired hotel with traditional Rajasthani architecture, elegant interiors and views of the Aravalli hills.', 12500, 6, 4.9, 248, ['Swimming pool','Spa','Restaurant','Wifi','Gym','Room service','Free parking','Airport transfers','Conference hall']],
    ['Ocean Pearl Beach Resort', 'Beach Resort', 'Candolim', 'Goa', 'A tropical beachfront resort featuring ocean-view rooms, landscaped gardens and easy access to the beach.', 9800, 5, 4.8, 192, ['Beach access','Swimming pool','Beach restaurant','Bar','Spa','Wifi','Water sports','Free parking','Breakfast']],
    ['Skyline Grand Mumbai', 'Business Hotel', 'Bandra Kurla Complex, Mumbai', 'Maharashtra', 'A contemporary business hotel offering premium rooms, modern workspaces and convenient access to Mumbai\'s commercial district.', 11000, 4, 4.7, 310, ['Business centre','Meeting rooms','Gym','Restaurant','Wifi','Laundry','Airport transfers','Concierge','Free parking']],
    ['Himalayan Vista Retreat', 'Mountain Resort', 'Old Manali', 'Himachal Pradesh', 'A mountain-facing retreat with cozy rooms, wooden interiors and panoramic Himalayan views.', 7500, 6, 4.8, 156, ['Mountain view','Restaurant','Bonfire','Wifi','Free parking','Indoor games','Room service','Travel desk']],
    ['Lakeview Heritage Suites', 'Heritage Hotel', 'Lake Pichola, Udaipur', 'Rajasthan', 'An elegant heritage-style property overlooking Lake Pichola, featuring traditional decor and peaceful lake-facing suites.', 14000, 4, 4.9, 275, ['Lake-view restaurant','Rooftop dining','Swimming pool','Spa','Wifi','Cultural performances','Boat tours','Concierge']],
    ['Green Lagoon Resort', 'Nature Resort', 'Alleppey', 'Kerala', 'A tranquil backwater resort surrounded by coconut trees and lush greenery, offering a relaxing Kerala experience.', 8200, 5, 4.8, 184, ['Backwater cruises','Swimming pool','Ayurvedic spa','Restaurant','Wifi','Garden','Free parking','Fishing']],
    ['Urban Nest Boutique Hotel', 'Boutique Hotel', 'Indiranagar, Bengaluru', 'Karnataka', 'A stylish urban hotel with minimalist interiors, thoughtfully designed rooms and easy access to cafes and shopping.', 6500, 3, 4.6, 122, ['Cafe','Wifi','Co-working space','Gym','Laundry','Room service','Free parking','24-hour reception']],
    ['Ganga Serenity Wellness Hotel', 'Wellness Hotel', 'Tapovan, Rishikesh', 'Uttarakhand', 'A peaceful riverside wellness property designed for relaxation, meditation and yoga experiences.', 7200, 4, 4.8, 209, ['Yoga studio','Meditation hall','Vegetarian restaurant','Spa','Wifi','River-view terrace','Wellness sessions','Free parking']],
    ['Imperial Crown Residency', 'Premium Hotel', 'Aerocity, New Delhi', 'Delhi', 'A premium city hotel with contemporary rooms, elegant dining and convenient airport connectivity.', 10500, 4, 4.7, 340, ['Swimming pool','Gym','Multiple restaurants','Spa','Wifi','Airport shuttle','Conference rooms','Concierge','Free parking']],
    ['Misty Hills Grand Resort', 'Hill Resort', 'Darjeeling', 'West Bengal', 'A cozy hill resort overlooking tea gardens and distant Himalayan peaks, with warm interiors and scenic outdoor spaces.', 8000, 5, 4.8, 167, ['Tea lounge','Mountain-view restaurant','Fireplace','Garden','Wifi','Free parking','Sightseeing desk','Room service']],
  ];
  const imageFiles = ['01-royal-amber','02-ocean-pearl','03-skyline-grand','04-himalayan-vista','05-lakeview-heritage','06-green-lagoon','07-urban-nest','08-ganga-serenity','09-imperial-crown','10-misty-hills'];

  for (let i = 0; i < hotels.length; i++) {
    const [title, propertyType, city, state, description, price, guests, rating, reviewCount, amenities] = hotels[i];
    await Listing.create({
      title, description, category: 'Hotels', propertyType,
      location: { address: city, city, state, country: 'India' },
      price, guests, bedrooms: 1, beds: 1, bathrooms: 1, amenities,
      images: [`/uploads/hotels/${imageFiles[i]}.png`, 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200', 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1200', 'https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=1200', 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=1200'],
      host: hosts[i % 2]._id, rating, reviewCount,
    });
  }
  console.log('Auto-seed complete: 10 Indian hotels created.');
};
