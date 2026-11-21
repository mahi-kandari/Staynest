import 'dotenv/config';
import mongoose from 'mongoose';

const connectDB = async () => {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/airbnb_clone';

  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
    });
    console.log(`✅ MongoDB Connected to Local/Atlas: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.warn(`⚠️ Could not connect to MongoDB at ${uri}: ${error.message}`);
    console.log('🚀 Starting built-in MongoDB Memory Server for seamless standalone operation...');
    
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      const mongod = await MongoMemoryServer.create();
      const inMemoryUri = mongod.getUri();
      const conn = await mongoose.connect(inMemoryUri);
      console.log(`✅ MongoDB Memory Server running at: ${inMemoryUri}`);
      
      // Auto-seed initial data into memory database
      try {
        const { autoSeed } = await import('../seed/autoSeed.js');
        await autoSeed();
      } catch (seedErr) {
        console.error('Auto seed note:', seedErr.message);
      }

      return conn;
    } catch (memError) {
      console.error('❌ Failed to start MongoDB Memory Server:', memError.message);
      throw memError;
    }
  }
};

export default connectDB;
