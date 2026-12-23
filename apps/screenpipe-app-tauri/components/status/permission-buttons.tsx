import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Check, Lock, Settings, X } from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import { commands, OSPermissionsCheck, OSPermissionStatus } from "@/lib/utils/tauri";
import { openPermissionSettingsWithFlow, requestPermissionWithFlow } from "@/lib/utils/permission-flow";
import { usePlatform } from "@/lib/hooks/use-platform";
import localforage from "localforage";

interface PermissionButtonsProps {
  hideWindowOnClick?: boolean;
}

export const PermissionButtons: React.FC<PermissionButtonsProps> = ({
  hideWindowOnClick = false,
}) => {
  const [permissions, setPermissions] = useState<OSPermissionsCheck | null>(
    null
  );
  const { isMac: isMacOS } = usePlatform();

  // Initial permission check (once)
  useEffect(() => {
    const checkPermissions = async () => {
      if (isMacOS) {
        try {
          const perms = await commands.doPermissionsCheck(true);
          setPermissions(perms);
        } catch (error) {
          console.error("Failed to check permissions:", error);
        }
      }
    };

    checkPermissions();
  }, [isMacOS]);

  const handlePermissionButton = async () => {
    try {
      // Hide the main window so user can see the system settings
      if (hideWindowOnClick) {
        await commands.closeWindow("Main");
      }

      await requestPermissionWithFlow("screenRecording");

      // Refresh permissions after request
      const perms = await commands.doPermissionsCheck(false);
      setPermissions(perms);

      await localforage.setItem("screenPermissionRestartPending", true);

      toast({
        title: "再起動が必要です",
        description:
          "画面録画権限を適用するため、アプリを再起動してください",
        duration: 5000,
      });
    } catch (error) {
      console.error("Failed to request screen permission:", error);
      toast({
        title: "エラー",
        description: "画面録画の権限を要求できませんでした",
        variant: "destructive",
        duration: 3000,
      });
    }
  };

  const handleOpenPermissionSettings = async () => {
    try {
      // Hide the main window so user can see the system settings
      if (hideWindowOnClick) {
        await commands.closeWindow("Main");
      }

      await openPermissionSettingsWithFlow("screenRecording");
    } catch (error) {
      console.error("failed to open screen permission settings:", error);
      toast({
        title: "エラー",
        description: "画面録画の権限設定を開けませんでした",
        variant: "destructive",
        duration: 3000,
      });
    }
  };

  if (!isMacOS) return null;

  const isPermitted = (status: OSPermissionStatus) =>
    status === "granted" || status === "notNeeded";

  return (
    <div className="flex items-center gap-2">
      {permissions && (
        <span>
          {isPermitted(permissions.screenRecording) ? (
            <Check className="h-4 w-4 text-green-500" />
          ) : (
            <X className="h-4 w-4 text-red-500" />
          )}
        </span>
      )}
      <Button
        variant="outline"
        className="text-sm justify-center w-[220px]"
        onClick={handlePermissionButton}
      >
        画面録画へのアクセスを許可
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        onClick={handleOpenPermissionSettings}
        title="画面録画の設定を開く"
      >
        <Settings className="h-4 w-4" />
      </Button>
    </div>
  );
};
