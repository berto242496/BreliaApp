import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('Test1234!', 10);
  const roles: Role[] = ['ADMIN', 'FUNDAE', 'TUTOR', 'USUARIO'];
  const users: any = {};
  for (const role of roles) {
    users[role] = await prisma.user.upsert({
      where: { email: `${role.toLowerCase()}@demo.local` },
      update: {},
      create: {
        role,
        nombre: role,
        apellidos: 'Demo',
        dniNie: role === 'ADMIN' ? '12345678Z' : role === 'FUNDAE' ? '12345679S' : role === 'TUTOR' ? '12345680Q' : '12345681V',
        email: `${role.toLowerCase()}@demo.local`,
        passwordHash,
        consentimiento: true,
        consentimientoAt: new Date()
      }
    });
  }
  const course = await prisma.course.create({ data: { titulo: 'Curso SCORM Demo', status: 'published', defaultTutorId: users.TUTOR.id, tags: ['demo'] } });
  const cohort = await prisma.cohort.create({ data: { courseId: course.id, tutorId: users.TUTOR.id, startDate: new Date(), endDate: new Date(Date.now() + 30 * 86400000), status: 'active', cupo: 50 } });
  await prisma.enrollment.create({ data: { userId: users.USUARIO.id, cohortId: cohort.id, assignedById: users.ADMIN.id } });
}

main().finally(() => prisma.$disconnect());
