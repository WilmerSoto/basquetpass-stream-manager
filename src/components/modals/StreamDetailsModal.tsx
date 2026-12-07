import StreamDetails from "@/components/modals/StreamDetails";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useModalStore } from "@/store/useModalStore";
import type { Stream } from "@/types/Stream";
import { Info } from "lucide-react";
import type { RefObject } from "react";

interface StreamDetailsDialogContentProps {
  stream: Stream | null;
  onExitToAction: () => void;
  finalFocus?: RefObject<HTMLButtonElement | null>;
}

export function StreamDetailsDialogContent({
  stream,
  onExitToAction,
  finalFocus,
}: StreamDetailsDialogContentProps) {
  return (
    <DialogContent
      className="bg-accent max-h-[95vh] w-[calc(100%-2rem)] max-w-300 overflow-y-auto rounded-none sm:max-w-300"
      finalFocus={finalFocus}
      forceBackdrop
    >
      <DialogHeader>
        <DialogTitle className="flex items-center justify-center gap-2 pr-8 text-center text-xl font-bold">
          <Info className="text-primary" />
          Detalles Técnicos - {stream?.title}
        </DialogTitle>
      </DialogHeader>
      <StreamDetails streamForInfo={stream} onExitToAction={onExitToAction} />
    </DialogContent>
  );
}

export default function StreamDetailsModal() {
  const { isInfoOpen, streamForInfo, closeInfoModal } = useModalStore();
  return (
    <Dialog open={isInfoOpen} onOpenChange={closeInfoModal}>
      <StreamDetailsDialogContent
        stream={streamForInfo}
        onExitToAction={closeInfoModal}
      />
    </Dialog>
  );
}
