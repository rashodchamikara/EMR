import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { OrganizationContextGuard } from '../auth/guards/organization-context.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CareResultsService } from './care-results.service';
import { ResultActionDto, SaveResultDto } from './care-results.dto';
@Controller('organizations/:organizationId/encounters/:encounterId/care/orders/:orderId/structured-result')
@UseGuards(OrganizationContextGuard)
export class CareResultsController {
 constructor(private readonly service:CareResultsService){}
 @Get() @Header('Cache-Control','no-store') @RequirePermissions('encounters.read','care.read')
 read(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) encounterId:string,@Param('orderId',ParseUUIDPipe) orderId:string,@CurrentUser() actor:AuthenticatedUser){return this.service.read(org,encounterId,orderId,actor);}
 @Put() @Header('Cache-Control','no-store') @RequirePermissions('encounters.read','care.read','care.reports.upload')
 save(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) encounterId:string,@Param('orderId',ParseUUIDPipe) orderId:string,@Body() dto:SaveResultDto,@CurrentUser() actor:AuthenticatedUser){return this.service.save(org,encounterId,orderId,dto,actor);}
 @Post('finalize') @Header('Cache-Control','no-store') @RequirePermissions('encounters.read','care.read','care.reports.upload')
 finalize(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) encounterId:string,@Param('orderId',ParseUUIDPipe) orderId:string,@Body() dto:ResultActionDto,@CurrentUser() actor:AuthenticatedUser){return this.service.action(org,encounterId,orderId,{...dto,action:'FINALIZE'},actor);}
 @Post('review') @Header('Cache-Control','no-store') @RequirePermissions('encounters.read','care.read','care.write')
 review(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) encounterId:string,@Param('orderId',ParseUUIDPipe) orderId:string,@Body() dto:ResultActionDto,@CurrentUser() actor:AuthenticatedUser){return this.service.action(org,encounterId,orderId,{...dto,action:'REVIEW'},actor);}
 @Post('reopen') @Header('Cache-Control','no-store') @RequirePermissions('encounters.read','care.read','care.write')
 reopen(@Param('organizationId',ParseUUIDPipe) org:string,@Param('encounterId',ParseUUIDPipe) encounterId:string,@Param('orderId',ParseUUIDPipe) orderId:string,@Body() dto:ResultActionDto,@CurrentUser() actor:AuthenticatedUser){return this.service.action(org,encounterId,orderId,{...dto,action:'REOPEN'},actor);}
}
