import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';

import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { intercepteurBouchons } from './core/bouchons/intercepteur';
import { intercepteurSession } from './core/gardes';

// les bouchons viennent après l'intercepteur de session, qui voit ainsi passer leurs réponses 401
const intercepteurs = environment.bouchons ? [intercepteurSession, intercepteurBouchons] : [intercepteurSession];

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors(intercepteurs)),
  ],
};
