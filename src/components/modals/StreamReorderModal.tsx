import { ArrowDownUp, GripVertical, Info } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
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
import { useModalStore } from "@/store/useModalStore";
import { useStreamStore } from "@/store/useStreamStore";

const subscribeToClient = () => () => {};

export default function StreamReorderModal() {
  const streams = useStreamStore((state) => state.streams);
  const moveStream = useStreamStore((state) => state.moveStream);
  const openInfoModal = useModalStore((state) => state.openInfoModal);
  const isClient = useSyncExternalStore(
    subscribeToClient,
    () => true,
    () => false,
  );
  const canReorder = isClient && streams.length >= 2;
  const [open, setOpen] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null);

  function clearDrag() {
    setDraggedId(null);
    setTargetId(null);
  }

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
          <Button
            className="bg-yellow-500/30 text-yellow-500 hover:bg-yellow-500/40 aria-disabled:cursor-default aria-disabled:opacity-50"
          />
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
        <ol className="space-y-2 overflow-y-auto">
          {streams.map((stream, index) => (
            <li
              key={stream.id}
              data-drop-target={
                draggedId !== stream.id && targetId === stream.id
              }
              data-dragging={draggedId === stream.id}
              className="bg-card data-[drop-target=true]:border-primary flex min-w-0 items-center gap-2 rounded-md border p-2 data-[dragging=true]:opacity-50"
              onDragOver={(event) => {
                if (draggedId === null) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setTargetId(stream.id);
              }}
              onDragLeave={(event) => {
                if (
                  event.relatedTarget instanceof Node &&
                  event.currentTarget.contains(event.relatedTarget)
                )
                  return;
                setTargetId((current) =>
                  current === stream.id ? null : current,
                );
              }}
              onDrop={(event) => {
                if (draggedId === null) return;
                event.preventDefault();
                moveStream(draggedId, stream.id);
                clearDrag();
              }}
            >
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="cursor-grab active:cursor-grabbing"
                aria-label={`Mover ${stream.title}, posición ${index + 1} de ${streams.length}`}
                aria-keyshortcuts="ArrowUp ArrowDown"
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", stream.id);
                  setDraggedId(stream.id);
                }}
                onDragEnd={clearDrag}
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
                onClick={() => {
                  clearDrag();
                  setOpen(false);
                  openInfoModal(stream);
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
      </DialogContent>
    </Dialog>
  );
}
