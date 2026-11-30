import { InvestigationsController } from './investigations.controller';
import { InvestigationsService } from './investigations.service';
import { CareResultsController } from "./care-results.controller";
import { CareResultsService } from "./care-results.service";
import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { EncountersRepository } from "../encounters/encounters.repository";
import { CareController } from "./care.controller";
import { CareService } from "./care.service";
import { CareAiService } from "./care-ai.service";
@Module({
  imports: [AuthModule],
  exports: [CareAiService],
  controllers: [CareController, CareResultsController, InvestigationsController],
  providers: [EncountersRepository, CareService, CareAiService, CareResultsService, InvestigationsService],
})
export class CareModule {}
