-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'FUNDAE', 'TUTOR', 'USUARIO');
CREATE TYPE "FieldType" AS ENUM ('text', 'number', 'date', 'select');
CREATE TYPE "CourseStatus" AS ENUM ('draft', 'published');
CREATE TYPE "ScormVersion" AS ENUM ('v1_2', 'v2004');
CREATE TYPE "CohortStatus" AS ENUM ('active', 'inactive');
CREATE TYPE "EnrollmentStatus" AS ENUM ('enrolled', 'in_progress', 'completed');
CREATE TYPE "AuditType" AS ENUM ('login', 'logout', 'scorm', 'admin');
CREATE TYPE "ExportType" AS ENUM ('xml1', 'xml2', 'xml3');

CREATE TABLE "User" (
  "id" TEXT PRIMARY KEY,
  "role" "Role" NOT NULL,
  "nombre" TEXT NOT NULL,
  "apellidos" TEXT NOT NULL,
  "dniNie" TEXT NOT NULL UNIQUE,
  "email" TEXT NOT NULL UNIQUE,
  "telefono" TEXT,
  "empresa" TEXT,
  "cifEmpresa" TEXT,
  "cnaeEmpresa" TEXT,
  "passwordHash" TEXT NOT NULL,
  "consentimiento" BOOLEAN NOT NULL DEFAULT false,
  "consentimientoAt" TIMESTAMP,
  "lastLoginAt" TIMESTAMP,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "DynamicFieldDefinition" (
  "id" TEXT PRIMARY KEY,
  "key" TEXT UNIQUE NOT NULL,
  "label" TEXT NOT NULL,
  "type" "FieldType" NOT NULL,
  "required" BOOLEAN NOT NULL DEFAULT false,
  "options" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "DynamicFieldValue" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "fieldId" TEXT NOT NULL REFERENCES "DynamicFieldDefinition"("id") ON DELETE CASCADE,
  "valueText" TEXT,
  "valueNumber" DOUBLE PRECISION,
  "valueDate" TIMESTAMP,
  "valueSelect" TEXT,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Course" (
  "id" TEXT PRIMARY KEY,
  "titulo" TEXT NOT NULL,
  "descripcion" TEXT,
  "categoria" TEXT,
  "duracionEstimada" INTEGER,
  "modalidad" TEXT,
  "codigoInterno" TEXT,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "idioma" TEXT,
  "status" "CourseStatus" NOT NULL DEFAULT 'draft',
  "defaultTutorId" TEXT REFERENCES "User"("id"),
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "ScormPackage" (
  "id" TEXT PRIMARY KEY,
  "courseId" TEXT NOT NULL UNIQUE REFERENCES "Course"("id") ON DELETE CASCADE,
  "version" "ScormVersion" NOT NULL,
  "zipPath" TEXT NOT NULL,
  "extractPath" TEXT NOT NULL,
  "manifestPath" TEXT NOT NULL,
  "launchUrl" TEXT,
  "manifestJson" JSONB NOT NULL,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Cohort" (
  "id" TEXT PRIMARY KEY,
  "courseId" TEXT NOT NULL REFERENCES "Course"("id") ON DELETE CASCADE,
  "startDate" TIMESTAMP NOT NULL,
  "endDate" TIMESTAMP NOT NULL,
  "tutorId" TEXT NOT NULL REFERENCES "User"("id"),
  "cupo" INTEGER,
  "status" "CohortStatus" NOT NULL DEFAULT 'active',
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Enrollment" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "cohortId" TEXT NOT NULL REFERENCES "Cohort"("id") ON DELETE CASCADE,
  "assignedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "assignedById" TEXT NOT NULL REFERENCES "User"("id"),
  "status" "EnrollmentStatus" NOT NULL DEFAULT 'enrolled',
  "lastAccessAt" TIMESTAMP,
  "attempts" INTEGER NOT NULL DEFAULT 1,
  UNIQUE("userId", "cohortId")
);

CREATE TABLE "ScormKV" (
  "id" TEXT PRIMARY KEY,
  "enrollmentId" TEXT NOT NULL REFERENCES "Enrollment"("id") ON DELETE CASCADE,
  "attempt" INTEGER NOT NULL,
  "key" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "updatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("enrollmentId", "attempt", "key")
);

CREATE TABLE "ScormAggregate" (
  "enrollmentId" TEXT PRIMARY KEY REFERENCES "Enrollment"("id") ON DELETE CASCADE,
  "attempt" INTEGER NOT NULL,
  "completionStatus" TEXT,
  "successStatus" TEXT,
  "lessonStatus" TEXT,
  "scoreRaw" DOUBLE PRECISION,
  "scoreScaled" DOUBLE PRECISION,
  "totalTimeSeconds" INTEGER NOT NULL DEFAULT 0,
  "lastCommitAt" TIMESTAMP,
  "lastTerminateAt" TIMESTAMP
);

CREATE TABLE "AuditLog" (
  "id" TEXT PRIMARY KEY,
  "type" "AuditType" NOT NULL,
  "userId" TEXT REFERENCES "User"("id"),
  "cohortId" TEXT REFERENCES "Cohort"("id"),
  "courseId" TEXT REFERENCES "Course"("id"),
  "enrollmentId" TEXT REFERENCES "Enrollment"("id"),
  "ip" TEXT NOT NULL,
  "userAgent" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "details" JSONB NOT NULL,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "ExportTemplate" (
  "id" TEXT PRIMARY KEY,
  "type" "ExportType" NOT NULL,
  "name" TEXT NOT NULL,
  "mapping" JSONB NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
