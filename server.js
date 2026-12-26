import express from 'express';
import { startServer } from './src/server.js';

void express;

const { app } = await startServer({ listen: false });

export default app;
