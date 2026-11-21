import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../models/User.js';
import Listing from '../models/Listing.js';
import Booking from '../models/Booking.js';
import connectDB from '../config/db.js';

dotenv.config();

const hotelImageSets = [
  ['/uploads/hotels/01-royal-amber.png', 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200', 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1200', 'https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=1200', 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=1200'],
  ['/uploads/hotels/02-ocean-pearl.png', 'https://images.unsplash.com/photo-1540541338287-41700207dee6?w=1200', 'https://images.unsplash.com/photo-1571003123894-1f0594d2b5d9?w=1200', 'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?w=1200', 'https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200'],
  ['/uploads/hotels/03-skyline-grand.png', 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1200', 'https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=1200', 'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=1200', 'https://images.unsplash.com/photo-1590490360182-c33d57733427?w=1200'],
  ['/uploads/hotels/04-himalayan-vista.png', 'https://images.unsplash.com/photo-1510798831971-661eb04b3739?w=1200', 'https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?w=1200', 'https://images.unsplash.com/photo-1502784444187-359ac186c5bb?w=1200', 'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=1200'],
  ['/uploads/hotels/05-lakeview-heritage.png', 'https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=1200', 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=1200', 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200', 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1200'],
  ['/uploads/hotels/06-green-lagoon.png', 'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?w=1200', 'https://images.unsplash.com/photo-1540541338287-41700207dee6?w=1200', 'https://images.unsplash.com/photo-1571003123894-1f0594d2b5d9?w=1200', 'https://images.unsplash.com/photo-1584132967334-10e028bd69f7?w=1200'],
  ['/uploads/hotels/07-urban-nest.png', 'https://images.unsplash.com/photo-1590490360182-c33d57733427?w=1200', 'https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=1200', 'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=1200', 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=1200'],
  ['/uploads/hotels/08-ganga-serenity.png', 'https://images.unsplash.com/photo-1540541338287-41700207dee6?w=1200', 'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=1200', 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=1200', 'https://images.unsplash.com/photo-1502784444187-359ac186c5bb?w=1200'],
  ['/uploads/hotels/09-imperial-crown.png', 'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=1200', 'https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=1200', 'https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200', 'https://images.unsplash.com/photo-1590490360182-c33d57733427?w=1200'],
  ['/uploads/hotels/10-misty-hills.png', 'https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?w=1200', 'https://images.unsplash.com/photo-1510798831971-661eb04b3739?w=1200', 'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=1200', 'https://images.unsplash.com/photo-1502784444187-359ac186c5bb?w=1200'],
];

const hotels = [
  ['Royal Amber Palace Hotel', 'Luxury Hotel', 'Jaipur', 'Rajasthan', 'A luxurious heritage-inspired hotel with traditional Rajasthani architecture, elegant interiors and views of the Aravalli hills.', 12500, 6, 80, 4.9, 248, ['Swimming pool', 'Spa', 'Restaurant', 'Wifi', 'Gym', 'Room service', 'Free parking', 'Airport transfers', 'Conference hall']],
  ['Ocean Pearl Beach Resort', 'Beach Resort', 'Candolim', 'Goa', 'A tropical beachfront resort featuring ocean-view rooms, landscaped gardens and easy access to the beach.', 9800, 5, 65, 4.8, 192, ['Beach access', 'Swimming pool', 'Beach restaurant', 'Bar', 'Spa', 'Wifi', 'Water sports', 'Free parking', 'Breakfast']],
  ['Skyline Grand Mumbai', 'Business Hotel', 'Bandra Kurla Complex, Mumbai', 'Maharashtra', 'A contemporary business hotel offering premium rooms, modern workspaces and convenient access to Mumbai\'s commercial district.', 11000, 4, 120, 4.7, 310, ['Business centre', 'Meeting rooms', 'Gym', 'Restaurant', 'Wifi', 'Laundry', 'Airport transfers', 'Concierge', 'Free parking']],
  ['Himalayan Vista Retreat', 'Mountain Resort', 'Old Manali', 'Himachal Pradesh', 'A mountain-facing retreat with cozy rooms, wooden interiors and panoramic Himalayan views.', 7500, 6, 42, 4.8, 156, ['Mountain view', 'Restaurant', 'Bonfire', 'Wifi', 'Free parking', 'Indoor games', 'Room service', 'Travel desk']],
  ['Lakeview Heritage Suites', 'Heritage Hotel', 'Lake Pichola, Udaipur', 'Rajasthan', 'An elegant heritage-style property overlooking Lake Pichola, featuring traditional decor and peaceful lake-facing suites.', 14000, 4, 35, 4.9, 275, ['Lake-view restaurant', 'Rooftop dining', 'Swimming pool', 'Spa', 'Wifi', 'Cultural performances', 'Boat tours', 'Concierge']],
  ['Green Lagoon Resort', 'Nature Resort', 'Alleppey', 'Kerala', 'A tranquil backwater resort surrounded by coconut trees and lush greenery, offering a relaxing Kerala experience.', 8200, 5, 50, 4.8, 184, ['Backwater cruises', 'Swimming pool', 'Ayurvedic spa', 'Restaurant', 'Wifi', 'Garden', 'Free parking', 'Fishing']],
  ['Urban Nest Boutique Hotel', 'Boutique Hotel', 'Indiranagar, Bengaluru', 'Karnataka', 'A stylish urban hotel with minimalist interiors, thoughtfully designed rooms and easy access to cafes and shopping.', 6500, 3, 30, 4.6, 122, ['Cafe', 'Wifi', 'Co-working space', 'Gym', 'Laundry', 'Room service', 'Free parking', '24-hour reception']],
  ['Ganga Serenity Wellness Hotel', 'Wellness Hotel', 'Tapovan, Rishikesh', 'Uttarakhand', 'A peaceful riverside wellness property designed for relaxation, meditation and yoga experiences.', 7200, 4, 38, 4.8, 209, ['Yoga studio', 'Meditation hall', 'Vegetarian restaurant', 'Spa', 'Wifi', 'River-view terrace', 'Wellness sessions', 'Free parking']],
  ['Imperial Crown Residency', 'Premium Hotel', 'Aerocity, New Delhi', 'Delhi', 'A premium city hotel with contemporary rooms, elegant dining and convenient airport connectivity.', 10500, 4, 100, 4.7, 340, ['Swimming pool', 'Gym', 'Multiple restaurants', 'Spa', 'Wifi', 'Airport shuttle', 'Conference rooms', 'Concierge', 'Free parking']],
  ['Misty Hills Grand Resort', 'Hill Resort', 'Darjeeling', 'West Bengal', 'A cozy hill resort overlooking tea gardens and distant Himalayan peaks, with warm interiors and scenic outdoor spaces.', 8000, 5, 45, 4.8, 167, ['Tea lounge', 'Mountain-view restaurant', 'Fireplace', 'Garden', 'Wifi', 'Free parking', 'Sightseeing desk', 'Room service']],
];

const airbnbListings = [
  ['The Azure Escape – Private Pool Villa','Villa','Lonavala','Maharashtra','Escape to a private hillside villa featuring an infinity pool, expansive glass windows, outdoor dining and beautiful valley views.',18000,10,4,6,4,4.96,48,['Private pool','Wifi','Kitchen','Barbecue','Garden','Free parking','Air conditioning','Smart TV','Washing machine','Outdoor dining'],2000,1200,'Aarav Mehta','Amazing Pools','/uploads/airbnb/01-azure-escape.jpg','Smart door lock'],
  ['Skyline Luxe – Modern City Apartment','Apartment','Gurugram','Haryana','A modern high-rise apartment with panoramic city views, comfortable workspaces and a fully equipped kitchen.',5500,4,2,2,2,4.89,36,['High-speed Wi-Fi','Kitchen','Workspace','Gym access','Lift','Free parking','Smart TV','Washing machine','Air conditioning','Security'],800,500,'Rhea Kapoor','Apartments','https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=1200','Digital keypad'],
  ['Pinewood Haven – Mountain Cottage','Cottage','Manali','Himachal Pradesh','A warm wooden cottage surrounded by pine trees, with a fireplace, mountain-facing balcony and peaceful garden.',6800,5,2,3,2,4.94,61,['Fireplace','Mountain-view balcony','Wifi','Kitchen','Garden','Barbecue','Free parking','Heating','Board games','Hot water'],700,500,'Kabir Thakur','Countryside','https://images.unsplash.com/photo-1510798831971-661eb04b3739?w=1200','Key lockbox'],
  ['Whispering Woods – Glass Forest Cabin','Cabin','Mukteshwar','Uttarakhand','A secluded glass-fronted cabin nestled in the Himalayan forest, offering peaceful surroundings, a private deck and stargazing opportunities.',8500,3,1,1,1,4.97,29,['Forest-view windows','Private deck','Wifi','Kitchenette','Fireplace','Heating','Outdoor seating','Free parking','Board games'],600,600,'Ishita Rawat','Mountain Cabins','/uploads/airbnb/04-whispering-woods.jpg','Keypad entry'],
  ['Casa Solana – Private Beach House','Beach House','Morjim','Goa','A tropical beachside home with open-air living spaces, palm-fringed gardens, a private plunge pool and easy beach access.',15000,8,3,4,3,4.95,42,['Beach access','Private plunge pool','Wifi','Kitchen','Outdoor shower','Garden','Barbecue','Air conditioning','Free parking','Smart TV'],1500,1000,'Neil D\'Souza','Beach Houses','https://images.unsplash.com/photo-1499793983690-e29da59ef1c2?w=1200','Smart lock'],
  ['Coconut Grove – Traditional Kerala Homestay','Homestay','Kumarakom','Kerala','A traditional Kerala-style home surrounded by coconut trees, with a peaceful garden and access to nearby backwaters.',4500,4,2,3,2,4.91,73,['Kitchen','Wifi','Garden','Breakfast','Bicycle rental','Free parking','Washing machine','Outdoor seating','Fishing arrangements'],500,400,'Ananya Nair','Homestays','https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?w=1200','Host-assisted check-in'],
  ['Lakefront Aura – Heritage City Apartment','Apartment','Udaipur','Rajasthan','A heritage-inspired apartment with traditional interiors, a private terrace and beautiful views of the surrounding old city.',6000,4,2,2,2,4.88,51,['Private terrace','Wifi','Kitchen','Air conditioning','Smart TV','Washing machine','Free parking','Workspace','City views'],800,500,'Dev Sharma','Villas','/uploads/airbnb/07-lakefront-aura.jpg','Digital keypad'],
  ['Desert Bloom – Royal Courtyard Villa','Villa','Jaipur','Rajasthan','A beautiful courtyard villa blending Rajasthani architectural details with modern luxury, featuring a private pool and outdoor dining.',12000,8,3,5,3,4.93,38,['Private pool','Courtyard','Wifi','Kitchen','Barbecue','Garden','Air conditioning','Free parking','Smart TV','Outdoor dining'],1200,800,'Meera Rathore','Villas','/uploads/airbnb/08-desert-bloom.jpg','Keypad entry'],
  ['Coffee Estate Hideaway – Plantation Cottage','Cottage','Madikeri','Karnataka','A peaceful cottage surrounded by coffee plantations, offering misty mornings, scenic balconies and a cozy fireplace.',5800,4,2,2,2,4.92,44,['Coffee plantation views','Wifi','Fireplace','Kitchen','Balcony','Garden','Breakfast','Free parking','Hiking trails','Outdoor seating'],700,500,'Arjun Rao','Plantations','/uploads/airbnb/09-coffee-estate.jpg','Lockbox'],
  ['Riverstone Retreat – Riverside Cabin','Cabin','Shivpuri, Rishikesh','Uttarakhand','A secluded riverside cabin with wooden interiors, a private outdoor deck and beautiful views of the surrounding Himalayan landscape.',7500,4,2,2,1,4.96,33,['River views','Private deck','Wifi','Kitchenette','Bonfire area','Outdoor seating','Heating','Free parking','Board games','Nature trails'],800,600,'Naman Bisht','Mountain Cabins','https://images.unsplash.com/photo-1510798831971-661eb04b3739?w=1200','Host-assisted check-in'],
];

const seedData = async () => {
  await connectDB();
  await Booking.deleteMany({});
  await Listing.deleteMany({});
  await User.deleteMany({});

  const hosts = [];
  for (const [name, email] of [
    ['Royal Heritage Hospitality', 'royal@staynest.in'],
    ['Staynest India Hotels', 'hotels@staynest.in'],
  ]) {
    hosts.push(await User.create({ name, email, password: 'password123', role: 'host', avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${name}`, bio: 'Verified hotel and resort partner.' }));
  }

  await User.create({ name: 'Sarah Jenkins', email: 'sarah@example.com', password: 'password123', role: 'guest', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah' });

  const created = [];
  for (let i = 0; i < hotels.length; i++) {
    const [title, propertyType, city, state, description, price, guests, rooms, rating, reviewCount, amenities] = hotels[i];
    created.push(await Listing.create({
      title,
      description,
      category: 'Hotels',
      propertyType,
      location: { address: city, city, state, country: 'India' },
      price,
      guests,
      bedrooms: 1,
      beds: 1,
      bathrooms: 1,
      amenities,
      images: hotelImageSets[i],
      host: hosts[i % hosts.length]._id,
      rating,
      reviewCount,
      checkInTime: i === 1 || i === 5 ? '13:00' : i === 6 ? '12:00' : i === 2 || i === 8 ? '14:00' : '14:00',
      checkOutTime: i === 2 || i === 8 ? '12:00' : '11:00',
    }));
  }

  for (let i = 0; i < airbnbListings.length; i++) {
    const [title, propertyType, city, state, description, price, guests, bedrooms, beds, bathrooms, rating, reviewCount, amenities, cleaningFee, serviceFee, hostName, category, mainImage, selfCheckIn] = airbnbListings[i];
    const host = await User.create({
      name: hostName,
      email: `${hostName.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.+|\.+$/g, '')}@staynest.in`,
      password: 'password123',
      role: 'host',
      avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(hostName)}`,
      bio: `${hostName} is a verified Superhost.`,
    });
    const supportingImages = [
      'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?w=1200',
      'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?w=1200',
      'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200',
      'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=1200',
    ];
    created.push(await Listing.create({
      title,
      description: `${description}\n\nCheck-in: ${i === 5 ? '12 PM' : i === 2 ? '1 PM' : i === 8 ? '1 PM' : i === 3 ? '2 PM' : i === 9 ? '2 PM' : i === 1 ? '3 PM' : '2 PM'}.\nCheck-out: ${i === 3 ? '10 AM' : i === 5 ? '10 AM' : i === 1 ? '11 AM' : i === 2 ? '11 AM' : i === 8 ? '11 AM' : i === 9 ? '11 AM' : '11 AM'}.\nSelf check-in: ${selfCheckIn}.`,
      category,
      propertyType,
      location: { address: city, city, state, country: 'India' },
      price,
      cleaningFee: 200,
      serviceFee: 300,
      guests,
      bedrooms,
      beds,
      bathrooms,
      amenities,
      images: [mainImage, ...supportingImages],
      host: host._id,
      rating,
      reviewCount,
      checkInTime: i === 1 ? '15:00' : i === 2 || i === 5 || i === 8 ? '13:00' : i === 9 ? '14:00' : '14:00',
      checkOutTime: i === 3 || i === 5 ? '10:00' : '11:00',
    }));
  }

  console.log(`Seeding complete: ${created.length} listings created (${hotels.length} hotels and ${airbnbListings.length} Airbnb-style properties).`);
  await mongoose.disconnect();
};

seedData().catch((error) => {
  console.error(error);
  process.exit(1);
});
