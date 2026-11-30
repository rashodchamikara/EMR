import { PharmacyModule } from "./modules/pharmacy/pharmacy.module";
import { CareModule } from "./modules/care/care.module";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import appConfig from "./config/app.config";
import databaseConfig from "./config/database.config";
import { envValidationSchema } from "./config/env.validation";
import { PrismaModule } from "./database/prisma.module";
import { HealthModule } from "./health/health.module";
import { OrganizationsModule } from "./modules/organizations/organizations.module";
import authConfig from "./config/auth.config";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { APP_GUARD } from "@nestjs/core";
import { AuthModule } from "./modules/auth/auth.module";
import { FacilitiesModule } from "./modules/facilities/facilities.module";
import { DepartmentsModule } from "./modules/departments/departments.module";
import { RoomsModule } from "./modules/rooms/rooms.module";
import { StaffModule } from "./modules/staff/staff.module";
import { PractitionersModule } from "./modules/practitioners/practitioners.module";
import { PatientsModule } from "./modules/patients/patients.module";
import { AppointmentsModule } from "./modules/appointments/appointments.module";
import { EncountersModule } from "./modules/encounters/encounters.module";
import { ClinicalModule } from "./modules/clinical/clinical.module";
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [appConfig, databaseConfig, authConfig],
      validationSchema: envValidationSchema,
      validationOptions: { allowUnknown: true, abortEarly: false },
    }),
    ThrottlerModule.forRoot([{ name: "default", ttl: 60_000, limit: 100 }]),
    PrismaModule,
    AuthModule,
    HealthModule,
    OrganizationsModule,
    FacilitiesModule,
    DepartmentsModule,
    RoomsModule,
    StaffModule,
    PractitionersModule,
    PatientsModule,
    AppointmentsModule,
    EncountersModule,
    ClinicalModule,
    CareModule,
    PharmacyModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
