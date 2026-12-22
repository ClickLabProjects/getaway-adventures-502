import { Global, Logger, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CONFIG, type Config } from '../config/config';
import { GuardaAuth } from './guarda-auth';
import { USUARIOS_PANEL, UsuariosPanelDb } from './usuarios-panel.service';
import { VERIFICADOR_TOKEN, VerificadorCognito, VerificadorDev } from './verificador-token';
import { YoController } from './yo.controller';

@Global()
@Module({
  controllers: [YoController],
  providers: [
    {
      provide: VERIFICADOR_TOKEN,
      inject: [CONFIG],
      useFactory: (config: Config) => {
        if (config.authModo !== 'dev') return new VerificadorCognito(config);
        new Logger('Auth').warn('AUTH_MODO=dev ACTIVO: se aceptan tokens "dev.<sub>" sin Cognito. Solo para desarrollo local.');
        return new VerificadorDev();
      },
    },
    { provide: USUARIOS_PANEL, useClass: UsuariosPanelDb },
    { provide: APP_GUARD, useClass: GuardaAuth },
  ],
  exports: [VERIFICADOR_TOKEN, USUARIOS_PANEL],
})
export class AuthModule {}
