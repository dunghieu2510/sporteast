import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { AdminFlyembedController } from "./admin-flyembed.controller";
import { FlyembedService } from "./flyembed.service";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AdminFlyembedController],
  providers: [FlyembedService],
})
export class FlyembedModule {}
