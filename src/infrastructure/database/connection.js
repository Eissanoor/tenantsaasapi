import mongoose from 'mongoose';

export async function connectDatabase(uri, logger) {
  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    autoIndex: false,
    serverSelectionTimeoutMS: 5000,
  });

  logger.info({ readyState: mongoose.connection.readyState }, 'mongodb connected');
  return mongoose.connection;
}

export async function disconnectDatabase(logger) {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('mongodb disconnected');
  }
}

export function getDatabaseState() {
  return mongoose.connection.readyState;
}
