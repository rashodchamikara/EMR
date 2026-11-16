"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PrismaService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const adapter_mariadb_1 = require("@prisma/adapter-mariadb");
const client_1 = require("../generated/prisma/client");
let PrismaService = class PrismaService extends client_1.PrismaClient {
    constructor(configService) {
        const host = String(configService.getOrThrow('database.host'));
        const port = Number(configService.getOrThrow('database.port'));
        const user = String(configService.getOrThrow('database.user'));
        const password = String(configService.getOrThrow('database.password'));
        const database = String(configService.getOrThrow('database.name'));
        const connectionLimit = Number(configService.getOrThrow('database.connectionLimit'));
        if (!Number.isInteger(port) || port <= 0) {
            throw new Error(`Invalid database port: ${String(port)}`);
        }
        if (!Number.isInteger(connectionLimit) || connectionLimit <= 0) {
            throw new Error(`Invalid database connection limit: ${String(connectionLimit)}`);
        }
        console.log('### DATABASE CONFIG ###');
        console.log({
            host,
            port,
            user,
            database,
            connectionLimit,
        });
        const adapter = new adapter_mariadb_1.PrismaMariaDb({
            host,
            port,
            user,
            password,
            database,
            connectionLimit,
            connectTimeout: 5_000,
            acquireTimeout: 10_000,
            idleTimeout: 300,
            allowPublicKeyRetrieval: true,
        });
        super({
            adapter,
            log: ['error'],
        });
    }
    async onModuleInit() {
        console.log('### Prisma connecting...');
        await this.$connect();
        console.log('### Prisma initialized');
    }
    async onModuleDestroy() {
        await this.$disconnect();
    }
};
exports.PrismaService = PrismaService;
exports.PrismaService = PrismaService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], PrismaService);
