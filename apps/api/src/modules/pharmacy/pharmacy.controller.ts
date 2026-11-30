import { BadRequestException, Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { OrganizationContextGuard } from '../auth/guards/organization-context.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CareAiService } from '../care/care-ai.service';
import { PharmacyService } from './pharmacy.service';
import { AdjustDto, BatchStatusDto, CloseDto, DispenseDto, ProductDto, ReceiveDto, ReorderDto, SuggestNamesDto, ProductUpdateDto } from './pharmacy.dto';
function page(v:string|undefined){const n=Number(v??1);if(!Number.isSafeInteger(n)||n<1||n>100000)throw new BadRequestException('Invalid page.');return n;}
function search(v:string|undefined){if(v!==undefined&&(typeof v!=='string'||v.length>200))throw new BadRequestException('Invalid search.');return v?.trim()??'';}
@Controller('organizations/:organizationId/pharmacy')
@UseGuards(OrganizationContextGuard)
@RequirePermissions('pharmacy.manage')
export class PharmacyController {
 constructor(private readonly pharmacy:PharmacyService,private readonly ai:CareAiService){}
 @Header('Cache-Control','no-store') @Get('facilities') facilities(@Param('organizationId',ParseUUIDPipe) org:string,@CurrentUser() a:AuthenticatedUser){return this.pharmacy.facilities(org,a);}
 @Header('Cache-Control','no-store') @Get(':facilityId/dashboard') dashboard(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@CurrentUser() a:AuthenticatedUser){return this.pharmacy.dashboard(org,fid,a);}
 @Header('Cache-Control','no-store') @Get(':facilityId/products') products(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@CurrentUser() a:AuthenticatedUser,@Query('q') q?:string){return this.pharmacy.products(org,fid,a,search(q));}
 @Header('Cache-Control','no-store') @Post(':facilityId/products') create(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@CurrentUser() a:AuthenticatedUser,@Body() d:ProductDto){return this.pharmacy.createProduct(org,fid,a,d);}
 @Header('Cache-Control','no-store') @Post(':facilityId/products/:productId/update') update(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@Param('productId',ParseUUIDPipe) id:string,@CurrentUser() a:AuthenticatedUser,@Body() d:ProductUpdateDto){return this.pharmacy.updateProduct(org,fid,a,id,d);}
 @Header('Cache-Control','no-store') @Post(':facilityId/suggestions') @Throttle({default:{limit:6,ttl:60000}}) async suggestions(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@CurrentUser() a:AuthenticatedUser,@Body() d:SuggestNamesDto){await this.pharmacy.authorizeSuggestions(org,fid,a);return this.ai.suggestNames(d.query,true);}
 @Header('Cache-Control','no-store') @Get(':facilityId/inventory') inventory(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@CurrentUser() a:AuthenticatedUser,@Query('page') p?:string,@Query('q') q?:string,@Query('alerts') alerts?:string){return this.pharmacy.stock(org,fid,a,page(p),search(q),alerts==='true');}
 @Header('Cache-Control','no-store') @Post(':facilityId/inventory/receive') receive(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@CurrentUser() a:AuthenticatedUser,@Body() d:ReceiveDto){return this.pharmacy.receive(org,fid,a,d);}
 @Header('Cache-Control','no-store') @Post(':facilityId/inventory/reorder') reorder(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@CurrentUser() a:AuthenticatedUser,@Body() d:ReorderDto){return this.pharmacy.reorder(org,fid,a,d);}
 @Header('Cache-Control','no-store') @Post(':facilityId/inventory/adjust') adjust(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@CurrentUser() a:AuthenticatedUser,@Body() d:AdjustDto){return this.pharmacy.adjust(org,fid,a,d);}
 @Header('Cache-Control','no-store') @Post(':facilityId/inventory/batch-status') status(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@CurrentUser() a:AuthenticatedUser,@Body() d:BatchStatusDto){return this.pharmacy.batchStatus(org,fid,a,d);}
 @Header('Cache-Control','no-store') @Get(':facilityId/prescriptions') queue(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@CurrentUser() a:AuthenticatedUser,@Query('page') p?:string,@Query('history') history?:string,@Query('q') q?:string){return this.pharmacy.queue(org,fid,a,page(p),history==='true',search(q));}
 @Header('Cache-Control','no-store') @Get(':facilityId/prescriptions/:orderId') detail(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@Param('orderId',ParseUUIDPipe) id:string,@CurrentUser() a:AuthenticatedUser){return this.pharmacy.detail(org,fid,a,id);}
 @Header('Cache-Control','no-store') @Post(':facilityId/prescriptions/:orderId/dispense') dispense(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@Param('orderId',ParseUUIDPipe) id:string,@CurrentUser() a:AuthenticatedUser,@Body() d:DispenseDto){return this.pharmacy.dispense(org,fid,a,id,d);}
 @Header('Cache-Control','no-store') @Post(':facilityId/prescriptions/:orderId/close') close(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@Param('orderId',ParseUUIDPipe) id:string,@CurrentUser() a:AuthenticatedUser,@Body() d:CloseDto){return this.pharmacy.close(org,fid,a,id,d);}
 @Header('Cache-Control','no-store') @Get(':facilityId/activity') activity(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@CurrentUser() a:AuthenticatedUser,@Query('page') p?:string){return this.pharmacy.activity(org,fid,a,page(p));}
 @Header('Cache-Control','no-store') @Get(':facilityId/movements') movements(@Param('organizationId',ParseUUIDPipe) org:string,@Param('facilityId',ParseUUIDPipe) fid:string,@CurrentUser() a:AuthenticatedUser,@Query('page') p?:string){return this.pharmacy.movements(org,fid,a,page(p));}
}
