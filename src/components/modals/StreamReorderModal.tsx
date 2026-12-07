import { ArrowDownUp, GripVertical, Info } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { StreamDetailsDialogContent } from "@/components/modals/StreamDetailsModal";
import { useStreamStore } from "@/store/useStreamStore";
import type { Stream } from "@/types/Stream";

const subscribeToClient = () => () => {};

export default function StreamReorderModal() {
  const streams = useStreamStore((state) => state.streams);
  const moveStream = useStreamStore((state) => state.moveStream);
  const isClient = useSyncExternalStore(
    subscribeToClient,
    () => true,
    () => false,
  );
  const canReorder = isClient && streams.length >= 2;
  const [open, setOpen] = useState(false);
  const [streamForDetails, setStreamForDetails] = useState<Stream | null>(null);
  const detailsTrigger = useRef<HTMLButtonElement | null>(null);
  const [drag, setDrag] = useState<{
    streamId: string;
    pointerId: number;
  } | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const draggedId = drag?.streamId;

  function clearDrag() {
    setDrag(null);
    setTargetId(null);
  }

  useEffect(() => {
    if (!drag) return;
    const { pointerId, streamId } = drag;

    function getDropTarget(event: PointerEvent) {
      const row = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-stream-id]");
      return row && listRef.current?.contains(row)
        ? (row.dataset.streamId ?? null)
        : null;
    }

    function trackPointer(event: PointerEvent) {
      if (event.pointerId === pointerId) setTargetId(getDropTarget(event));
    }

    function drop(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      const target = getDropTarget(event);
      if (target) moveStream(streamId, target);
      clearDrag();
    }

    function cancel(event: PointerEvent) {
      if (event.pointerId === pointerId) clearDrag();
    }

    window.addEventListener("pointermove", trackPointer, true);
    window.addEventListener("pointerup", drop, true);
    window.addEventListener("pointercancel", cancel, true);
    window.addEventListener("blur", clearDrag);
    return () => {
      window.removeEventListener("pointermove", trackPointer, true);
      window.removeEventListener("pointerup", drop, true);
      window.removeEventListener("pointercancel", cancel, true);
      window.removeEventListener("blur", clearDrag);
    };
  }, [drag, moveStream]);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen && !canReorder) return;
        setOpen(nextOpen);
        if (!nextOpen) clearDrag();
      }}
    >
      <DialogTrigger
        aria-disabled={!canReorder}
        render={
          <Button className="bg-yellow-500/30 text-yellow-500 hover:bg-yellow-500/40 aria-disabled:cursor-default aria-disabled:opacity-50" />
        }
      >
        <ArrowDownUp data-icon="inline-start" />
        Reordenar
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="pr-8 text-lg font-bold">
            Reordenar partidos
          </DialogTitle>
          <DialogDescription>
            Arrastra los partidos o usa las flechas al enfocar el control de
            arrastre. El orden se guarda al instante.
          </DialogDescription>
        </DialogHeader>
        <ol ref={listRef} className="space-y-2 overflow-y-auto select-none">
          {streams.map((stream, index) => (
            <li
              key={stream.id}
              data-stream-id={stream.id}
              data-drop-target={
                draggedId !== stream.id && targetId === stream.id
              }
              data-dragging={draggedId === stream.id}
              className="bg-card data-[drop-target=true]:border-primary flex min-w-0 items-center gap-2 rounded-md border p-2 data-[dragging=true]:opacity-50"
            >
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="cursor-grab touch-none active:cursor-grabbing"
                aria-label={`Mover ${stream.title}, posición ${index + 1} de ${streams.length}`}
                aria-keyshortcuts="ArrowUp ArrowDown"
                onPointerDown={(event) => {
                  if (!event.isPrimary || event.button !== 0 || drag) return;
                  event.preventDefault();
                  event.currentTarget.focus();
                  setDrag({ streamId: stream.id, pointerId: event.pointerId });
                }}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowUp" && event.key !== "ArrowDown")
                    return;
                  event.preventDefault();
                  const target =
                    streams[index + (event.key === "ArrowUp" ? -1 : 1)];
                  if (!target) return;

                  const handle = event.currentTarget;
                  moveStream(stream.id, target.id);
                  requestAnimationFrame(() => handle.focus());
                }}
              >
                <GripVertical />
              </Button>
              <span
                className="text-muted-foreground tabular-nums"
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <span
                className="min-w-0 flex-1 truncate font-medium"
                title={stream.title}
              >
                {stream.title}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Ver detalles de ${stream.title}`}
                title="Ver detalles técnicos"
                onClick={(event) => {
                  clearDrag();
                  detailsTrigger.current = event.currentTarget;
                  setStreamForDetails(stream);
                }}
              >
                <Info />
              </Button>
            </li>
          ))}
        </ol>
        <DialogFooter>
          <DialogClose render={<Button />}>Listo</DialogClose>
        </DialogFooter>
        <Dialog
          open={streamForDetails !== null}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setStreamForDetails(null);
          }}
        >
          <StreamDetailsDialogContent
            stream={streamForDetails}
            finalFocus={detailsTrigger}
            onExitToAction={() => {
              setStreamForDetails(null);
              setOpen(false);
            }}
          />
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
