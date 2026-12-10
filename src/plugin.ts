import { OpenBugReportCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/open-bug-report-command-handler';
import { OpenDemoVaultCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/open-demo-vault-command-handler';
import { PluginSettingsTabComponent } from '@mnaoumov/obsidian-lib/components/plugin-settings-tab-component';
import { PluginDataHandler } from '@mnaoumov/obsidian-lib/data-handler';
import { PluginBase } from '@mnaoumov/obsidian-lib/plugin/plugin';
import { PluginEventSourceImpl } from '@mnaoumov/obsidian-lib/plugin/plugin-event-source';

import { AutoRefreshStatusBarComponent } from './auto-refresh-status-bar-component.ts';
import { CopyActiveViewTypeCommandHandler } from './command-handlers/copy-active-view-type-command-handler.ts';
import { RefreshActiveViewCommandHandler } from './command-handlers/refresh-active-view-command-handler.ts';
import { RefreshAllOpenViewsCommandHandler } from './command-handlers/refresh-all-open-views-command-handler.ts';
import { RefreshAllVisibleViewsCommandHandler } from './command-handlers/refresh-all-visible-views-command-handler.ts';
import { ToggleAutoRefreshPauseCommandHandler } from './command-handlers/toggle-auto-refresh-pause-command-handler.ts';
import { PluginSettingsComponent } from './plugin-settings-component.ts';
import { PluginSettingsTab } from './plugin-settings-tab.ts';
import { RefreshAnyViewComponent } from './refresh-any-view-component.ts';
import { ViewTypeDisplay } from './view-type-display.ts';

export class Plugin extends PluginBase {
  protected override async onloadImpl(): Promise<void> {
    const pluginSettingsComponent = this.addChild(
      new PluginSettingsComponent({
        dataHandler: new PluginDataHandler(this),
        pluginEventSource: new PluginEventSourceImpl(this)
      })
    );
    this.pluginSettingsComponent = pluginSettingsComponent;

    this.addChild(
      new PluginSettingsTabComponent({
        gitHubRepo: 'mnaoumov/obsidian-refresh-any-view',
        plugin: this,
        pluginSettingsTab: new PluginSettingsTab({
          plugin: this,
          pluginSettingsComponent
        })
      })
    );

    const viewTypeDisplay = new ViewTypeDisplay({
      app: this.app,
      pluginNoticeComponent: this.pluginNoticeComponent
    });

    const refreshAnyViewComponent = this.addChild(
      new RefreshAnyViewComponent({
        app: this.app,
        pluginNoticeComponent: this.pluginNoticeComponent,
        pluginSettingsComponent,
        viewTypeDisplay
      })
    );

    this.addChild(
      new AutoRefreshStatusBarComponent({
        pluginSettingsComponent,
        refreshAnyViewComponent,
        statusBarItemEl: this.addStatusBarItem()
      })
    );

    await this.commandHandlerComponent.registerCommandHandlers(() => [
      new RefreshActiveViewCommandHandler({
        refreshAnyViewComponent
      }),
      new RefreshAllVisibleViewsCommandHandler({
        refreshAnyViewComponent
      }),
      new RefreshAllOpenViewsCommandHandler({
        refreshAnyViewComponent
      }),
      new ToggleAutoRefreshPauseCommandHandler({
        refreshAnyViewComponent
      }),
      new CopyActiveViewTypeCommandHandler({
        refreshAnyViewComponent,
        viewTypeDisplay
      }),
      new OpenBugReportCommandHandler({
        app: this.app,
        gitHubRepo: 'mnaoumov/obsidian-refresh-any-view',
        pluginId: this.manifest.id
      }),
      new OpenDemoVaultCommandHandler({
        app: this.app,
        pluginId: this.manifest.id,
        pluginNoticeComponent: this.pluginNoticeComponent,
        pluginVersion: this.manifest.version
      })
    ]);
  }
}
