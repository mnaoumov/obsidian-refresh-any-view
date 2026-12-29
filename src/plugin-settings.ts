export enum AutoRefreshMode {
  ActiveView = 'ActiveView',
  AllOpenViews = 'AllOpenViews',
  AllVisibleViews = 'AllVisibleViews',
  Off = 'Off'
}

export class PluginSettings {
  public autoRefreshFrontmatterPropertyName = 'auto-refresh';
  // eslint-disable-next-line no-magic-numbers -- Magic numbers are OK in settings.
  public autoRefreshIntervalInSeconds = 5;
  public autoRefreshMode: AutoRefreshMode = AutoRefreshMode.Off;
  public excludeViewTypesForAutoRefresh: readonly string[] = [];
  public includeViewTypesForAutoRefresh: readonly string[] = [];
  public shouldAutoRefreshMarkdownViewInSourceMode = false;
  public shouldAutoRefreshOnDayChange = false;
  public shouldAutoRefreshOnFileChange = false;
  public shouldAutoRefreshOnWindowFocus = false;
  public shouldLoadDeferredViewsOnAutoRefresh = false;
  public shouldLoadDeferredViewsOnStart = false;
  public shouldUseQuickMarkdownViewRefresh = true;

  public isViewTypeIncluded(viewType: string): boolean {
    return (this.includeViewTypesForAutoRefresh.length === 0 || this.includeViewTypesForAutoRefresh.includes(viewType))
      && !this.excludeViewTypesForAutoRefresh.includes(viewType);
  }
}
