import { Component, type ErrorInfo, type ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <Card>
          <CardContent className="py-8">
            <div className="flex flex-col items-center justify-center text-center text-muted-foreground">
              <span className="mb-2 text-2xl">⚠️</span>
              <p className="text-sm font-medium">
                {this.props.fallbackTitle ?? "Something went wrong"}
              </p>
              <p className="mt-1 max-w-xs text-xs text-gray-400">
                {this.state.error?.message ?? "An unexpected error occurred"}
              </p>
              <button
                onClick={() => this.setState({ hasError: false, error: null })}
                className="mt-3 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-gray-700"
              >
                Try again
              </button>
            </div>
          </CardContent>
        </Card>
      );
    }
    return this.props.children;
  }
}
