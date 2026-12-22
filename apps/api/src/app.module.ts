import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { SinCachePanelInterceptor } from './plataforma/http/sin-cache-panel.interceptor';
import { AuthModule } from './plataforma/auth/auth.module';
import { ConfigModule } from './plataforma/config/config.module';
import { DbModule } from './plataforma/db/db.module';
import { ErroresModule } from './plataforma/errores/errores.module';
import { RelojModule } from './plataforma/reloj/reloj.module';
import { SaludModule } from './plataforma/salud/salud.module';
import { CatalogoModule } from './modulos/catalogo/catalogo.module';
import { ReservasModule } from './modulos/reservas/reservas.module';
import { PromocionesModule } from './modulos/promociones/promociones.module';
import { PanelReservasModule } from './modulos/panel-reservas/panel-reservas.module';
import { PagosModule } from './modulos/pagos/pagos.module';
import { PanelCatalogoModule } from './modulos/panel-catalogo/panel-catalogo.module';
import { PanelPromocionesModule } from './modulos/panel-promociones/panel-promociones.module';
import { ClientesModule } from './modulos/clientes/clientes.module';
import { DashboardModule } from './modulos/dashboard/dashboard.module';
import { PanelConfigModule } from './modulos/panel-config/panel-config.module';
import { ImagenesModule } from './modulos/imagenes/imagenes.module';

@Module({
  imports: [ConfigModule, DbModule, RelojModule, ErroresModule, AuthModule, SaludModule, CatalogoModule, PromocionesModule, ReservasModule,
    PanelReservasModule, PagosModule, PanelCatalogoModule, PanelPromocionesModule, ClientesModule, DashboardModule, PanelConfigModule, ImagenesModule],
  providers: [{ provide: APP_INTERCEPTOR, useClass: SinCachePanelInterceptor }],
})
export class AppModule {}
