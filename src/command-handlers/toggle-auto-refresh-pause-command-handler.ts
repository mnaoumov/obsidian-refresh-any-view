/**
 * @file
 *
 * The command that pauses automatic refresh, or resumes it.
 *
 * Ported from `Dataview Toggle` (https://github.com/p1tt1/obsidian-dataview-toggle), its `toggle-auto-refresh`
 * command in `src/main.ts`, and generalized from pausing `Dataview` to pausing this plugin's own automatic refresh.
 *
 * MIT License
 *
 * Copyright (c) 2026 p1tt1
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import { GlobalCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/global-command-handler';

import type { RefreshAnyViewComponent } from '../refresh-any-view-component.ts';

interface ToggleAutoRefreshPauseCommandHandlerConstructorParams {
  readonly refreshAnyViewComponent: RefreshAnyViewComponent;
}

export class ToggleAutoRefreshPauseCommandHandler extends GlobalCommandHandler {
  private readonly refreshAnyViewComponent: RefreshAnyViewComponent;

  public constructor(params: ToggleAutoRefreshPauseCommandHandlerConstructorParams) {
    super({
      icon: 'pause',
      id: 'toggle-auto-refresh-pause',
      name: 'Pause or resume auto refresh'
    });
    this.refreshAnyViewComponent = params.refreshAnyViewComponent;
  }

  /**
   * Offers the command while there is something to pause, or something to resume.
   *
   * @returns Whether automatic refresh is configured or paused.
   */
  protected override canExecute(): boolean {
    return this.refreshAnyViewComponent.isAutoRefreshPaused || this.refreshAnyViewComponent.isAutoRefreshConfigured();
  }

  protected override async execute(): Promise<void> {
    await this.refreshAnyViewComponent.toggleAutoRefreshPause();
  }
}
