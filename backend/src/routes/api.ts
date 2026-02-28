import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { create } from 'xmlbuilder2';
import { EnrollmentStatus, ExportType, Prisma, Role, ScormVersion } from '@prisma/client';
import { prisma } from '../prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { ApiError } from '../middleware/error';
import { isValidDniNie } from '../utils/dni';
import { parseScormManifest, safeExtractZip, scormTimeToSeconds } from '../utils/scorm';

const router = express.Router();
const uploadDir = process.env.UPLOAD_DIR ?? 'storage/uploads';
const extractRoot = process.env.EXTRACT_DIR ?? 'storage/scorm';
fs.mkdirSync(uploadDir, { recursive: true });
fs.mkdirSync(extractRoot, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9_.-]/g, '_')}`)
  }),
  limits: { fileSize: Number(process.env.MAX_ZIP_MB ?? 50) * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.originalname.toLowerCase().endsWith('.zip')) return cb(new ApiError(400, 'Only .zip file allowed'));
    cb(null, true);
  }
});

function sign(userId: string, role: Role) {
  return jwt.sign({ userId, role }, process.env.JWT_SECRET as string, { expiresIn: '1d' });
}

async function audit(req: express.Request, data: Omit<Prisma.AuditLogUncheckedCreateInput, 'ip' | 'userAgent'>) {
  await prisma.auditLog.create({ data: { ip: req.ip, userAgent: req.get('user-agent') ?? 'unknown', ...data } });
}

async function assertEnrollmentScope(userId: string, role: Role, enrollmentId: string) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: { cohort: true }
  });
  if (!enrollment) throw new ApiError(404, 'Enrollment not found');

  if (role === 'ADMIN' || role === 'FUNDAE') return enrollment;
  if (role === 'USUARIO' && enrollment.userId === userId) return enrollment;
  if (role === 'TUTOR' && enrollment.cohort.tutorId === userId) return enrollment;
  throw new ApiError(403, 'Forbidden for enrollment scope');
}

router.post('/auth/login', async (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) throw new ApiError(400, 'email and password are required');

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active) throw new ApiError(401, 'Invalid credentials');
  if (!(await bcrypt.compare(password, user.passwordHash))) throw new ApiError(401, 'Invalid credentials');

  const token = sign(user.id, user.role);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit(req, { type: 'login', userId: user.id, action: 'login', details: {} });

  res.cookie('token', token, { httpOnly: true, sameSite: 'lax', secure: false }).json({ ok: true });
});

router.post('/auth/logout', requireAuth, async (req, res) => {
  await audit(req, { type: 'logout', userId: req.user!.userId, action: 'logout', details: {} });
  res.clearCookie('token').json({ ok: true });
});

router.get('/auth/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
  if (!user) throw new ApiError(404, 'User not found');
  res.json(user);
});

router.post('/users', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const { password, ...body } = req.body as Record<string, unknown> & { password?: string; dniNie?: string; email?: string };
  if (!password || typeof password !== 'string') throw new ApiError(400, 'password is required');
  if (!body.dniNie || typeof body.dniNie !== 'string' || !isValidDniNie(body.dniNie)) throw new ApiError(400, 'Invalid DNI/NIE');
  if (!body.email || typeof body.email !== 'string') throw new ApiError(400, 'Invalid email');

  const passwordHash = await bcrypt.hash(password, 10);
  try {
    const user = await prisma.user.create({ data: { ...(body as Prisma.UserCreateInput), passwordHash } });
    await audit(req, { type: 'admin', userId: req.user!.userId, action: 'create_user', details: { target: user.id } });
    res.status(201).json(user);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ApiError(409, 'Email or DNI already exists');
    throw error;
  }
});

router.get('/users', requireAuth, requireRole('ADMIN'), async (_req, res) => {
  res.json(await prisma.user.findMany({ orderBy: { createdAt: 'desc' } }));
});

router.patch('/users/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const data = req.body as Prisma.UserUpdateInput;
  if (typeof data.dniNie === 'string' && !isValidDniNie(data.dniNie)) throw new ApiError(400, 'Invalid DNI/NIE');
  const user = await prisma.user.update({ where: { id: req.params.id }, data });
  await audit(req, { type: 'admin', userId: req.user!.userId, action: 'update_user', details: { target: user.id } });
  res.json(user);
});

router.post('/dynamic-fields', requireAuth, requireRole('ADMIN'), async (req, res) => {
  res.status(201).json(await prisma.dynamicFieldDefinition.create({ data: req.body }));
});
router.get('/dynamic-fields', requireAuth, requireRole('ADMIN'), async (_req, res) => {
  res.json(await prisma.dynamicFieldDefinition.findMany({ orderBy: { createdAt: 'desc' } }));
});
router.post('/users/:id/dynamic-values', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const rows = req.body.values as Array<Prisma.DynamicFieldValueUncheckedCreateInput>;
  if (!Array.isArray(rows)) throw new ApiError(400, 'values array is required');
  const created = await Promise.all(rows.map((r) => prisma.dynamicFieldValue.create({ data: { userId: req.params.id, ...r } })));
  res.json(created);
});

router.post('/courses', requireAuth, requireRole('ADMIN'), async (req, res) => {
  res.status(201).json(await prisma.course.create({ data: req.body }));
});

router.post('/courses/:id/scorm', requireAuth, requireRole('ADMIN'), upload.single('zip'), async (req, res) => {
  if (!req.file) throw new ApiError(400, 'ZIP file is required');
  const course = await prisma.course.findUnique({ where: { id: req.params.id } });
  if (!course) throw new ApiError(404, 'Course not found');

  const extractPath = path.join(extractRoot, req.params.id, Date.now().toString());
  await safeExtractZip(req.file.path, extractPath);

  const { manifestPath, manifestJson, version, launchCandidates, manifestDirRelative } = await parseScormManifest(extractPath);
  const launchUrl = launchCandidates[0] ?? null;
  const resolvedLaunch = launchUrl ? path.posix.join(manifestDirRelative, launchUrl).replace(/^\/+/, '') : null;

  const scorm = await prisma.scormPackage.upsert({
    where: { courseId: req.params.id },
    update: { zipPath: req.file.path, extractPath, manifestPath, manifestJson, version: version as ScormVersion, launchUrl: resolvedLaunch },
    create: { courseId: req.params.id, zipPath: req.file.path, extractPath, manifestPath, manifestJson, version: version as ScormVersion, launchUrl: resolvedLaunch }
  });

  await audit(req, { type: 'admin', userId: req.user!.userId, courseId: req.params.id, action: 'upload_scorm', details: { version, launchCandidates } });
  res.json({ scorm, launchCandidates: launchCandidates.map((item) => path.posix.join(manifestDirRelative, item).replace(/^\/+/, '')) });
});

router.patch('/courses/:id/scorm/launch', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const launchUrl = String(req.body.launchUrl ?? '');
  if (!launchUrl) throw new ApiError(400, 'launchUrl is required');
  if (launchUrl.includes('..')) throw new ApiError(400, 'Invalid launchUrl');
  res.json(await prisma.scormPackage.update({ where: { courseId: req.params.id }, data: { launchUrl } }));
});

router.get('/catalog', async (_req, res) => {
  res.json(await prisma.course.findMany({ where: { status: 'published' }, select: { id: true, titulo: true, descripcion: true, categoria: true, idioma: true } }));
});

router.get('/courses/:id', requireAuth, async (req, res) => {
  res.json(await prisma.course.findUnique({ where: { id: req.params.id }, include: { scormPackage: true } }));
});

router.post('/cohorts', requireAuth, requireRole('ADMIN'), async (req, res) => {
  res.status(201).json(await prisma.cohort.create({ data: req.body }));
});
router.get('/cohorts', requireAuth, requireRole('ADMIN'), async (_req, res) => {
  res.json(await prisma.cohort.findMany({ include: { course: true, tutor: true } }));
});
router.patch('/cohorts/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
  res.json(await prisma.cohort.update({ where: { id: req.params.id }, data: req.body }));
});

router.post('/enrollments', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const enrollment = await prisma.enrollment.create({ data: { ...req.body, assignedById: req.user!.userId } });
  await audit(req, { type: 'admin', userId: req.user!.userId, cohortId: enrollment.cohortId, enrollmentId: enrollment.id, action: 'assign_enrollment', details: {} });
  res.status(201).json(enrollment);
});

router.get('/my/enrollments', requireAuth, requireRole('USUARIO'), async (req, res) => {
  res.json(await prisma.enrollment.findMany({ where: { userId: req.user!.userId }, include: { cohort: { include: { course: { include: { scormPackage: true } } } } } }));
});

router.get('/tutor/cohorts', requireAuth, requireRole('TUTOR'), async (req, res) => {
  res.json(await prisma.cohort.findMany({ where: { tutorId: req.user!.userId }, include: { enrollments: { include: { user: true, aggregate: true } }, course: true } }));
});

async function scormSet(enrollmentId: string, attempt: number, key: string, value: string) {
  await prisma.scormKV.upsert({
    where: { enrollmentId_attempt_key: { enrollmentId, attempt, key } },
    update: { value },
    create: { enrollmentId, attempt, key, value }
  });
}

async function updateAggregate(enrollmentId: string, version: '1.2' | '2004', action: 'commit' | 'finish') {
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId }, include: { scormKVs: true } });
  if (!enrollment) throw new ApiError(404, 'Enrollment not found');
  const attempt = enrollment.attempts;
  const map = new Map(enrollment.scormKVs.filter((x) => x.attempt === attempt).map((x) => [x.key, x.value]));
  const get = (k: string) => map.get(k);

  const total = scormTimeToSeconds(get(version === '1.2' ? 'cmi.core.total_time' : 'cmi.total_time')) + scormTimeToSeconds(get('cmi.session_time'));
  const aggregateData: Prisma.ScormAggregateUncheckedCreateInput = version === '1.2'
    ? {
      enrollmentId,
      attempt,
      lessonStatus: get('cmi.core.lesson_status'),
      scoreRaw: Number(get('cmi.core.score.raw') ?? 0),
      totalTimeSeconds: total
    }
    : {
      enrollmentId,
      attempt,
      completionStatus: get('cmi.completion_status'),
      successStatus: get('cmi.success_status'),
      scoreScaled: Number(get('cmi.score.scaled') ?? 0),
      scoreRaw: Number(get('cmi.score.raw') ?? 0),
      totalTimeSeconds: total
    };

  const agg = await prisma.scormAggregate.upsert({
    where: { enrollmentId },
    update: {
      ...aggregateData,
      lastCommitAt: action === 'commit' ? new Date() : undefined,
      lastTerminateAt: action === 'finish' ? new Date() : undefined
    },
    create: {
      ...aggregateData,
      lastCommitAt: action === 'commit' ? new Date() : undefined,
      lastTerminateAt: action === 'finish' ? new Date() : undefined
    }
  });

  const completed = [agg.lessonStatus, agg.completionStatus].some((v) => v === 'completed' || v === 'passed');
  await prisma.enrollment.update({
    where: { id: enrollmentId },
    data: { status: completed ? EnrollmentStatus.completed : EnrollmentStatus.in_progress, lastAccessAt: new Date() }
  });
}

const scormRouter = (version: '1.2' | '2004') => {
  const r = express.Router();
  r.use(requireAuth);

  r.post('/:enrollmentId/initialize', async (req, res) => {
    await assertEnrollmentScope(req.user!.userId, req.user!.role, req.params.enrollmentId);
    await audit(req, { type: 'scorm', userId: req.user!.userId, enrollmentId: req.params.enrollmentId, action: 'initialize', details: { version } });
    res.json({ result: 'true' });
  });

  r.post('/:enrollmentId/get', async (req, res) => {
    const enrollment = await assertEnrollmentScope(req.user!.userId, req.user!.role, req.params.enrollmentId);
    const attempt = Number(req.body.attempt ?? enrollment.attempts);
    const row = await prisma.scormKV.findUnique({ where: { enrollmentId_attempt_key: { enrollmentId: req.params.enrollmentId, attempt, key: String(req.body.key) } } });
    res.json({ value: row?.value ?? '' });
  });

  r.post('/:enrollmentId/set', async (req, res) => {
    const enrollment = await assertEnrollmentScope(req.user!.userId, req.user!.role, req.params.enrollmentId);
    const attempt = Number(req.body.attempt ?? enrollment.attempts);
    await scormSet(req.params.enrollmentId, attempt, String(req.body.key), String(req.body.value ?? ''));
    res.json({ result: 'true' });
  });

  r.post('/:enrollmentId/commit', async (req, res) => {
    await assertEnrollmentScope(req.user!.userId, req.user!.role, req.params.enrollmentId);
    await updateAggregate(req.params.enrollmentId, version, 'commit');
    await audit(req, { type: 'scorm', userId: req.user!.userId, enrollmentId: req.params.enrollmentId, action: 'commit', details: { version } });
    res.json({ result: 'true' });
  });

  const endPath = version === '1.2' ? 'finish' : 'terminate';
  r.post(`/:enrollmentId/${endPath}`, async (req, res) => {
    await assertEnrollmentScope(req.user!.userId, req.user!.role, req.params.enrollmentId);
    await updateAggregate(req.params.enrollmentId, version, 'finish');
    await audit(req, { type: 'scorm', userId: req.user!.userId, enrollmentId: req.params.enrollmentId, action: endPath, details: { version } });
    res.json({ result: 'true' });
  });
  return r;
};

router.use('/scorm/1.2', scormRouter('1.2'));
router.use('/scorm/2004', scormRouter('2004'));

router.post('/export-templates', requireAuth, requireRole('ADMIN'), async (req, res) => {
  res.status(201).json(await prisma.exportTemplate.create({ data: req.body }));
});
router.get('/export-templates', requireAuth, async (_req, res) => {
  res.json(await prisma.exportTemplate.findMany());
});

router.get('/logs', requireAuth, requireRole('ADMIN', 'FUNDAE'), async (_req, res) => {
  res.json(await prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }));
});

async function exportRows(query: Record<string, string | undefined>) {
  const where: Prisma.EnrollmentWhereInput = {};
  if (query.status) where.status = query.status as EnrollmentStatus;
  if (query.cohortId) where.cohortId = query.cohortId;
  if (query.courseId) where.cohort = { courseId: query.courseId };

  const enrollments = await prisma.enrollment.findMany({
    where,
    include: { user: true, cohort: { include: { course: true } }, aggregate: true }
  });

  return enrollments.map((e) => ({
    enrollmentId: e.id,
    nombre: e.user.nombre,
    apellidos: e.user.apellidos,
    email: e.user.email,
    dniNie: e.user.dniNie,
    curso: e.cohort.course.titulo,
    status: e.status,
    completionStatus: e.aggregate?.completionStatus ?? e.aggregate?.lessonStatus ?? '',
    scoreRaw: e.aggregate?.scoreRaw ?? '',
    totalTimeSeconds: e.aggregate?.totalTimeSeconds ?? 0
  }));
}

router.get('/exports/xml', requireAuth, requireRole('ADMIN', 'FUNDAE'), async (req, res) => {
  const type = (req.query.type as ExportType) || 'xml3';
  const rows = await exportRows(req.query as Record<string, string | undefined>);
  const root = create({ version: '1.0' }).ele('export', { type });
  rows.forEach((r) => {
    const item = root.ele('record');
    Object.entries(r).forEach(([key, value]) => item.ele(key).txt(String(value)));
  });
  res.type('application/xml').send(root.end({ prettyPrint: true }));
});

router.get('/exports/xlsx', requireAuth, requireRole('ADMIN', 'FUNDAE'), async (req, res) => {
  const rows = await exportRows(req.query as Record<string, string | undefined>);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('export');
  ws.columns = Object.keys(rows[0] ?? { enrollmentId: '' }).map((k) => ({ header: k, key: k }));
  rows.forEach((r) => ws.addRow(r));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="export.xlsx"');
  await wb.xlsx.write(res);
  res.end();
});

export default router;
