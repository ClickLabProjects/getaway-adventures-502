import { Inject, Injectable } from '@nestjs/common';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { CONFIG, type Config } from '../config/config';

export const VERIFICADOR_TOKEN = Symbol('VERIFICADOR_TOKEN');

export interface VerificadorToken {
  /** Devuelve el `sub` si el access token es válido; lanza si no. */
  verificar(token: string): Promise<{ sub: string }>;
}

@Injectable()
export class VerificadorCognito implements VerificadorToken {
  private readonly verificador;

  constructor(@Inject(CONFIG) config: Config) {
    if (!config.cognito) throw new Error('Configuración inválida. Faltan las variables COGNITO_*');
    this.verificador = CognitoJwtVerifier.create({
      userPoolId: config.cognito.userPoolId,
      tokenUse: 'access',
      clientId: config.cognito.clientId,
    });
  }

  async verificar(token: string): Promise<{ sub: string }> {
    const payload = await this.verificador.verify(token);
    return { sub: payload.sub };
  }
}

/**
 * Solo desarrollo local (AUTH_MODO=dev, que la config solo permite con NODE_ENV=development).
 * Acepta `dev.<sub>` con sub `^dev-[a-z0-9-]{1,60}$`; el rol sigue saliendo de ga.usuarios_panel.
 */
@Injectable()
export class VerificadorDev implements VerificadorToken {
  async verificar(token: string): Promise<{ sub: string }> {
    const m = /^dev\.(dev-[a-z0-9-]{1,60})$/.exec(token);
    if (!m?.[1]) throw new Error('token inválido');
    return { sub: m[1] };
  }
}
