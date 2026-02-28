import 'express-async-errors';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import apiRouter from './routes/api';
import { errorHandler } from './middleware/error';
import { prisma } from './prisma';

dotenv.config();
const app = express();
app.use(cors({ origin: 'http://localhost:3000', credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

app.use('/api', apiRouter);

const extractRoot = path.resolve(process.env.EXTRACT_DIR ?? 'storage/scorm');
app.get('/scorm/:courseId/*', async (req, res, next) => {
  try {
    const pkg = await prisma.scormPackage.findUnique({ where: { courseId: req.params.courseId } });
    if (!pkg) return res.status(404).end();
    const relative = req.params[0] || '';
    const fullPath = path.resolve(pkg.extractPath, relative);
    if (!fullPath.startsWith(path.resolve(pkg.extractPath))) return res.status(400).end();
    if (!fs.existsSync(fullPath)) return res.status(404).end();
    res.sendFile(fullPath);
  } catch (e) {
    next(e);
  }
});

app.use(errorHandler);
const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`API running on ${port}, scorm root ${extractRoot}`));
