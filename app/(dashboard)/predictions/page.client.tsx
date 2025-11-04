"use client";

import { useState } from "react";
import useSWR from "swr";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { OutliersCard } from "@/components/dashboard/outliers-card";
import { ModelOverview } from "@/components/predictions/model-overview";
import { KeyFactorsChart } from "@/components/predictions/key-factors-chart";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export default function PredictionsClient() {
  // Fetch FastAPI model info
  const { data: modelInfo } = useSWR(
    "http://localhost:8000/model/info",
    fetcher
  );
  const { data: healthCheck } = useSWR("http://localhost:8000/health", fetcher);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <SidebarTrigger />
          <h1 className="text-2xl font-semibold tracking-tight">
            Predictive Analytics (Neural Network)
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {healthCheck?.status === "healthy" && (
            <Badge variant="outline" className="bg-green-50 text-green-700">
              Model Active
            </Badge>
          )}
        </div>
      </div>

      {/* Neural Network Model Info Card */}
      {modelInfo && (
        <Card>
          <CardHeader>
            <CardTitle>Neural Network Model Status</CardTitle>
            <CardDescription>
              Deep learning model for student dropout prediction
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Accuracy</p>
                <p className="text-2xl font-bold">
                  {(modelInfo.performance.test_accuracy * 100).toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">AUC Score</p>
                <p className="text-2xl font-bold">
                  {modelInfo.performance.test_auc.toFixed(3)}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Input Features</p>
                <p className="text-2xl font-bold">
                  {modelInfo.architecture.input_features}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Classes</p>
                <p className="text-2xl font-bold">
                  {modelInfo.architecture.output_classes}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main content on the left */}
        <div className="lg:col-span-2 space-y-6">
          <ModelOverview />
          <KeyFactorsChart />
        </div>

        {/* Outlier card on the right */}
        <div className="lg:col-span-1 space-y-6">
          <OutliersCard />
        </div>
      </div>
    </div>
  );
}
