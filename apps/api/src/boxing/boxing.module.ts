import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { IndexNowModule } from "../indexnow/indexnow.module";
import { AdminBoxingController } from "./admin-boxing.controller";
import { BoxingService } from "./boxing.service";

@Module({
  imports: [PrismaModule, AuthModule, IndexNowModule],
  controllers: [AdminBoxingController],
  providers: [BoxingService],
})
export class BoxingModule {}
