// Shared test setup for ng-mocks.

import 'zone.js/plugins/vitest-patch';
// jsdom has no canvas implementation. This mock provides a 2D context (used by fabric and
// the drawing tool) and DOMMatrix, so tests don't need the native `canvas` package.
import 'vitest-canvas-mock';
import './assets/wise5/lib/jquery/jquery-global';
import process from 'process/browser';
import { ApplicationModule } from '@angular/core'; // eslint-disable-line import-x/order
import { BrowserModule } from '@angular/platform-browser'; // eslint-disable-line import-x/order
import { CommonModule } from '@angular/common'; // eslint-disable-line import-x/order
import { DefaultTitleStrategy, TitleStrategy } from '@angular/router'; // eslint-disable-line import-x/order
import { MockService, ngMocks } from 'ng-mocks'; // eslint-disable-line import-x/order
import { CanvasAdapter } from '@happy-dom/node-canvas-adapter';
import type { Window as HappyDOMWindow } from 'happy-dom';

globalThis.process ??= process;
globalThis.global ??= globalThis;

const happyDOM: HappyDOMWindow['happyDOM'] = Reflect.get(window, 'happyDOM');
happyDOM.settings.canvasAdapter = new CanvasAdapter();

ngMocks.autoSpy('vitest');
ngMocks.defaultMock(TitleStrategy, () => MockService(DefaultTitleStrategy));
ngMocks.globalKeep(ApplicationModule, true);
ngMocks.globalKeep(CommonModule, true);
ngMocks.globalKeep(BrowserModule, true);
