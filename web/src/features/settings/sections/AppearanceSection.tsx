/**
 * 外观分区 —— 主题的唯一入口（设置 → 外观）。
 * 三态：跟随系统 / 浅色 / 深色；`app/theme.ts` 是运行时唯一写入方。
 */
import { Monitor, Moon, Sun } from "lucide-react";
import * as React from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { Segmented } from "../../../components/ui/segmented";
import { applyTheme, readPref, THEME_LABEL, watchSystem, type ThemePref } from "../../../app/theme";

export function AppearanceSection() {
  const [pref, setPref] = React.useState<ThemePref>(() => readPref());

  React.useEffect(() => {
    if (pref !== "system") return;
    return watchSystem(() => applyTheme("system"));
  }, [pref]);

  const onChange = React.useCallback((next: ThemePref) => {
    setPref(next);
    applyTheme(next);
  }, []);

  return (
    <div className="flex max-w-[640px] flex-col gap-4">
      <Card>
        <CardHeader className="p-5 pb-2">
          <CardTitle>主题</CardTitle>
          <CardDescription>选择「跟随系统」时，会随系统的浅色 / 深色外观自动切换。</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 p-5 pt-3">
          <Segmented
            name="theme"
            ariaLabel="主题"
            value={pref}
            onChange={onChange}
            options={[
              { value: "system", label: THEME_LABEL.system, icon: Monitor, title: "跟随系统" },
              { value: "light", label: THEME_LABEL.light, icon: Sun, title: "浅色" },
              { value: "dark", label: THEME_LABEL.dark, icon: Moon, title: "深色" },
            ]}
          />
          <div className="text-2xs text-text-secondary">主题偏好只保存在当前浏览器中。</div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-5 pb-2">
          <CardTitle>关于界面</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-1.5 p-5 pt-2 text-13 leading-relaxed text-text-secondary">
          <div>Knowledge Hub 网页端，配色、字号与交互与 hanphone 系列客户端保持一致。</div>
          <div>图标与字体全部随应用打包，无需联网即可使用。</div>
        </CardContent>
      </Card>
    </div>
  );
}
