import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { EncountersRepository } from "../encounters/encounters.repository";
import { CareController } from "./care.controller";
import { CareService } from "./care.service";
import { CareAiService } from "./care-ai.service";
@Module({
  imports: [AuthModule],
  controllers: [CareController],
  providers: [EncountersRepository, CareService, CareAiService],
})
export class CareModule {}
