import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Throttle } from "@nestjs/throttler";
import type { Response } from "express";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { RequirePermissions } from "../auth/decorators/require-permissions.decorator";
import { OrganizationContextGuard } from "../auth/guards/organization-context.guard";
import { AvailabilityDto } from "../pharmacy/pharmacy.dto";
import { CareService } from "./care.service";
import { CareAiService } from "./care-ai.service";
import {
  AllergyDto,
  HistoryDto,
  OrderActionDto,
  OrderDto,
  ReasonDto,
  ReportUploadDto,
  SuggestDto,
  SummaryDto,
} from "./care.dto";
import type { IncomingFile } from "./care-rules";
const uploadOptions = {
  limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 4, parts: 5 },
};
@Controller("organizations/:organizationId/encounters/:encounterId/care")
@UseGuards(OrganizationContextGuard)
export class CareController {
  constructor(
    private readonly care: CareService,
    private readonly ai: CareAiService,
  ) {}
  @Post('pharmacy-availability')
  @RequirePermissions('encounters.read','care.read','care.write')
  @Header('Cache-Control','no-store')
  stock(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) id:string,@Body() dto:AvailabilityDto,@CurrentUser() actor:AuthenticatedUser){return this.care.pharmacyAvailability(org,id,dto,actor);}
  @Get('pharmacy-catalogue')
  @RequirePermissions('encounters.read','care.read','care.write')
  @Header('Cache-Control','no-store')
  catalogue(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) id:string,@Query('q') q:string,@CurrentUser() actor:AuthenticatedUser){if(typeof q!=='string'||q.trim().length<2||q.length>200)throw new BadRequestException('Enter 2–200 search characters.');return this.care.pharmacyCatalogue(org,id,q.trim(),actor);}
  @Get("orders")
  @RequirePermissions("encounters.read", "care.read", "care.read")
  @Header("Cache-Control", "no-store")
  list(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("encounterId", ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.care.list(org, id, actor);
  }
  @Post("orders")
  @RequirePermissions("encounters.read", "care.read", "care.write")
  @Header("Cache-Control", "no-store")
  create(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("encounterId", ParseUUIDPipe) id: string,
    @Body() dto: OrderDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.care.save(org, id, null, dto, actor);
  }
  @Put("orders/:orderId")
  @RequirePermissions("encounters.read", "care.read", "care.write")
  @Header("Cache-Control", "no-store")
  update(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("encounterId", ParseUUIDPipe) id: string,
    @Param("orderId", ParseUUIDPipe) oid: string,
    @Body() dto: OrderDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.care.save(org, id, oid, dto, actor);
  }
  @Post("orders/:orderId/action")
  @RequirePermissions("encounters.read", "care.read", "care.write")
  @Header("Cache-Control", "no-store")
  action(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("encounterId", ParseUUIDPipe) id: string,
    @Param("orderId", ParseUUIDPipe) oid: string,
    @Body() dto: OrderActionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.care.action(org, id, oid, dto, actor);
  }
  @Post("orders/:orderId/reports")
  @RequirePermissions("encounters.read", "care.read", "care.reports.upload")
  @Header("Cache-Control", "no-store")
  @UseInterceptors(FileInterceptor("file", uploadOptions))
  upload(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("encounterId", ParseUUIDPipe) id: string,
    @Param("orderId", ParseUUIDPipe) oid: string,
    @Body() dto: ReportUploadDto,
    @UploadedFile() file: IncomingFile | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.care.upload(org, id, oid, dto, file, actor);
  }
  @Post("orders/:orderId/reports/:reportId/entered-in-error")
  @RequirePermissions("encounters.read", "care.read", "care.reports.upload")
  @Header("Cache-Control", "no-store")
  reportError(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("encounterId", ParseUUIDPipe) id: string,
    @Param("orderId", ParseUUIDPipe) oid: string,
    @Param("reportId", ParseUUIDPipe) rid: string,
    @Body() dto: ReasonDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.care.reportError(org, id, oid, rid, dto, actor);
  }
  @Get("history")
  @RequirePermissions(
    "encounters.read",
    "care.read",
    "clinical.read",
    "care.read",
  )
  @Header("Cache-Control", "no-store")
  history(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("encounterId", ParseUUIDPipe) id: string,
    @Query() dto: HistoryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.care.history(org, id, dto.page, actor);
  }
  @Put("allergies")
  @RequirePermissions("encounters.read", "care.read", "care.write")
  @Header("Cache-Control", "no-store")
  allergies(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("encounterId", ParseUUIDPipe) id: string,
    @Body() dto: AllergyDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.care.allergies(org, id, dto, actor);
  }
  @Post("transcribe")
  @RequirePermissions("encounters.read", "care.read", "care.ai", "care.write")
  @Header("Cache-Control", "no-store")
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseInterceptors(FileInterceptor("file", uploadOptions))
  transcribe(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("encounterId", ParseUUIDPipe) id: string,
    @UploadedFile() file: IncomingFile | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.ai.transcribe(org, id, file, actor);
  }
  @Post("medication-suggestions")
  @RequirePermissions("encounters.read", "care.read", "care.ai", "care.write")
  @Header("Cache-Control", "no-store")
  @Throttle({ default: { limit: 6, ttl: 60000 } })
  suggest(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("encounterId", ParseUUIDPipe) id: string,
    @Body() dto: SuggestDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.ai.suggest(org, id, dto.query, actor);
  }
  @Post('summarize')
  @RequirePermissions('encounters.read','clinical.write','care.read','care.ai','care.write')
  @Header('Cache-Control','no-store')
  @Throttle({default:{limit:6,ttl:60000}})
  summarize(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) id:string,@Body() dto:SummaryDto,@CurrentUser() actor:AuthenticatedUser){return this.ai.summarize(org,id,dto.text,actor);}
  @Get("orders/:orderId/reports/:reportId")
  @RequirePermissions("encounters.read", "care.read")
  async download(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("encounterId", ParseUUIDPipe) id: string,
    @Param("orderId", ParseUUIDPipe) oid: string,
    @Param("reportId", ParseUUIDPipe) rid: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const file = await this.care.download(org, id, oid, rid, actor);
    res
      .set({
        "Content-Type": file.mime,
        "Content-Disposition": `attachment; filename="${file.name}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      })
      .send(Buffer.from(file.bytes));
  }
}
