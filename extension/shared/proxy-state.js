export function sameProxyValue(value, endpoint) {
  const proxy = value?.rules?.singleProxy;
  return value?.mode === "fixed_servers" &&
    proxy?.host === endpoint?.host &&
    proxy?.port === endpoint?.port &&
    proxy?.scheme === endpoint?.scheme;
}

export function createProxyRestoreState(levelOfControl, previousValue, endpoint) {
  return {
    restoreWithSet: levelOfControl === "controlled_by_this_extension",
    previousValue: levelOfControl === "controlled_by_this_extension" ? previousValue : null,
    appliedEndpoint: endpoint
  };
}

export function shouldRestoreProxy(current, restoreState) {
  return current?.levelOfControl === "controlled_by_this_extension" &&
    sameProxyValue(current.value, restoreState?.appliedEndpoint);
}

export function getProxyRestoreOperation(restoreState) {
  if (restoreState?.restoreWithSet && restoreState.previousValue) {
    return { type: "set", value: restoreState.previousValue };
  }
  return { type: "clear" };
}
