import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
// **FIX**: Removed useCallback as generateInsights is removed
import React, { useState, Fragment } from 'react';
// **FIX**: Removed CardFooter as insights section is removed
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, PieLabelRenderProps // Adjusted imports
} from 'recharts';
import {
  Database, BarChart3, TrendingUp,
  Download, Filter, Eye, DollarSign // **FIX**: Removed Sparkles, Loader2
} from 'lucide-react';
// **FIX**: Removed ReactMarkdown as insights section is removed
// import ReactMarkdown from "react-markdown";

// --- TYPES ---
interface GeoData {
  id: number | string;
  name: string;
  value: string;
  type: string;
  confidence: number;
  [key: string]: any;
}

interface Task {
  id: string | number;
  status: 'completed' | 'pending' | 'failed';
  description: string;
  result?: string;
}

interface DistributionData { // Generic type for Pop/GDP charts
  name: string;
  value: number;
  [key: string]: any;
}

interface TimeSeriesData {
  year: string;
  population?: number;
  temperature?: number;
  precipitation?: number;
  [key: string]: any;
}

interface ChartData {
  populationDistribution?: DistributionData[];
  gdpDistribution?: DistributionData[]; // Added GDP distribution
  landUseDistribution?: any[]; // Kept for type consistency, but chart removed
  trends?: TimeSeriesData[];
}

interface DataPanelProps {
  geoData?: GeoData[];
  tasks?: Task[];
  charts?: ChartData;
}

// --- Placeholder Data for Trends ---
const sampleTimeSeriesData: TimeSeriesData[] = [
  { year: '2019', population: 1.72, temperature: 14.8, precipitation: 680 },
  { year: '2020', population: 1.78, temperature: 15.1, precipitation: 720 },
  { year: '2021', population: 1.85, temperature: 15.4, precipitation: 650 },
  { year: '2022', population: 1.91, temperature: 15.9, precipitation: 580 },
  { year: '2023', population: 1.98, temperature: 16.2, precipitation: 620 },
  { year: '2024', population: 2.05, temperature: 16.5, precipitation: 610 },
];

// --- HELPER FUNCTIONS ---
const getTypeColor = (type: string): string => {
  const colors: { [key: string]: string } = { location: 'bg-indigo-500', demographic: 'bg-blue-500', economy: 'bg-emerald-500', land_use: 'bg-green-500', topographic: 'bg-amber-500', climate: 'bg-purple-500', hydrography: 'bg-cyan-500', infrastructure: 'bg-orange-500', }; return colors[type] || 'bg-gray-500';
};
const getConfidenceColor = (confidence: number): string => { if (confidence >= 0.9) return 'text-green-500'; if (confidence >= 0.8) return 'text-yellow-500'; return 'text-red-500'; };
const getStatusColor = (status: 'completed' | 'pending' | 'failed'): string => { switch(status) { case 'completed': return 'bg-green-500'; case 'pending': return 'bg-yellow-500 animate-pulse'; case 'failed': return 'bg-red-500'; default: return 'bg-gray-500'; } };

// --- SHARED STYLES ---
const customTooltipStyle = { backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '6px', fontSize: '12px', };

// --- REUSABLE SUB-COMPONENTS ---
const DataPanelHeader: React.FC = () => (
    <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-blue-500" />
            <h2 className="text-lg font-semibold text-foreground">Geospatial Data</h2>
        </div>
        <div className="flex gap-2">
            <Button variant="outline" size="sm">
                <Filter className="h-4 w-4 mr-2" /> Filter
            </Button>
            <Button variant="outline" size="sm">
                <Download className="h-4 w-4 mr-2" /> Export
            </Button>
        </div>
    </div>
);

interface ChartCardProps { title: string; icon: React.ReactNode; height?: number; children: React.ReactElement; }
const ChartCard: React.FC<ChartCardProps> = ({ title, icon, height = 200, children }) => (
 <Dialog>
  <DialogTrigger asChild>
   <Card className="chart-container cursor-pointer hover:border-blue-500/50 transition-colors p-4 rounded-lg bg-card border border-border">
    <div className="flex items-center justify-between mb-4">
     <h3 className="text-sm font-medium text-foreground">{title}</h3> {icon}
    </div>
    <ResponsiveContainer width="100%" height={height}>
      {React.cloneElement(children)}
    </ResponsiveContainer>
   </Card>
  </DialogTrigger>
  <DialogContent className="sm:max-w-[80vw] h-[70vh] flex flex-col">
   <DialogHeader> <DialogTitle>{title}</DialogTitle> </DialogHeader>
   <div className="flex-1 w-full h-full pt-4">
    <ResponsiveContainer width="100%" height="100%">
     {React.cloneElement(children)}
    </ResponsiveContainer>
   </div>
  </DialogContent>
 </Dialog>
);


// --- TAB CONTENT COMPONENTS ---

// Attributes Tab - Removed Gemini Insights feature
const AttributesTab: React.FC<{ geoData: GeoData[], tasks: Task[] }> = ({ geoData, tasks }) => {
  // Removed state and functions related to Gemini Insights

  return (
    <TabsContent value="attributes" className="p-4 space-y-4 m-0">
        {/* Regional Attributes Card */}
        <Card className="data-table bg-card border border-border rounded-lg overflow-hidden">
            {/* **FIX**: Removed Generate Insights button from header */}
            <div className="p-4 border-b border-border">
                <h3 className="text-sm font-medium text-foreground">Regional Attributes</h3>
                <p className="text-xs text-muted-foreground mt-1">
                    {geoData.length > 0 ? `${geoData.length} attributes identified from database` : "No attributes found."}
                </p>
            </div>
            {/* Attributes Table */}
            {geoData.length > 0 ? (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Attribute</TableHead>
                            <TableHead>Value</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Confidence</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {geoData.map((attr) => (
                            <TableRow key={attr.id}>
                                <TableCell className="font-medium">{attr.name}</TableCell>
                                <TableCell>{attr.value}</TableCell>
                                <TableCell>
                                    <Badge variant="secondary" className={`${getTypeColor(attr.type)} text-white text-xs`}>
                                        {attr.type.replace('_', ' ')}
                                    </Badge>
                                </TableCell>
                                <TableCell className={`${getConfidenceColor(attr.confidence)} font-medium`}>
                                    {(attr.confidence * 100).toFixed(0)}%
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            ) : (
                <div className="p-4 text-sm text-muted-foreground">No attributes data available for the current selection.</div>
            )}
            {/* **FIX**: Removed Insights Display Area (CardFooter) */}
        </Card>

        {/* Analysis Tasks Card */}
        {tasks.length > 0 && (
            <Card className="data-table bg-card border border-border rounded-lg">
                <div className="p-4 border-b border-border">
                    <h3 className="text-sm font-medium text-foreground">Analysis Tasks</h3>
                    <p className="text-xs text-muted-foreground mt-1"> Generated from latest query </p>
                </div>
                <div className="p-4 space-y-3">
                    {tasks.map((task) => (
                        <div key={task.id} className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg">
                            <div className={`w-3 h-3 rounded-full mt-1 flex-shrink-0 ${getStatusColor(task.status)}`} />
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{task.description}</p>
                                {task.result && (
                                    <p className="text-xs text-muted-foreground mt-1 break-words">{task.result}</p>
                                )}
                            </div>
                            <Badge variant={task.status === 'completed' ? 'default' : task.status === 'failed' ? 'destructive' : 'secondary'} className="text-xs ml-auto flex-shrink-0">
                                {task.status}
                            </Badge>
                        </div>
                    ))}
                </div>
            </Card>
        )}
    </TabsContent>
  );
};


// Charts Tab - Shows Population and GDP charts
const ChartsTab: React.FC<{ charts: ChartData }> = ({ charts }) => {
    const hasPopulationData = charts?.populationDistribution && charts.populationDistribution.length > 0;
    const hasGdpData = charts?.gdpDistribution && charts.gdpDistribution.length > 0;

  return (
    <TabsContent value="charts" className="p-4 space-y-4 m-0">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Population Chart */}
        {hasPopulationData ? (
          <ChartCard title="Population Distribution (Neighbors)" icon={<BarChart3 className="h-4 w-4 text-blue-500" />}>
            <BarChart data={charts.populationDistribution}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" interval={0} angle={-30} textAnchor="end" height={50} />
              <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" width={80} tickFormatter={(value) => value.toLocaleString()} />
              <Tooltip contentStyle={customTooltipStyle} formatter={(value: number) => `Pop: ${value.toLocaleString()}`} />
              <Bar dataKey="value" fill="hsl(var(--chart-1, 221 83% 53%))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartCard>
        ) : (
            <Card className="p-4 rounded-lg bg-card border border-border flex items-center justify-center min-h-[248px]">
                <p className="text-sm text-muted-foreground">No Population Distribution data available.</p>
            </Card>
        )}
        {/* GDP Chart */}
        {hasGdpData ? (
          <ChartCard title="GDP Distribution (Neighbors, Mil USD)" icon={<DollarSign className="h-4 w-4 text-emerald-500" />}>
            <BarChart data={charts.gdpDistribution}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" interval={0} angle={-30} textAnchor="end" height={50} />
              <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" width={80} tickFormatter={(value) => `$${value.toLocaleString()}M`} />
              <Tooltip contentStyle={customTooltipStyle} formatter={(value: number) => `GDP: $${value.toLocaleString()} Million`} />
              <Bar dataKey="value" fill="hsl(var(--chart-2, 142 71% 47%))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartCard>
        ) : (
            <Card className="p-4 rounded-lg bg-card border border-border flex items-center justify-center min-h-[248px]">
                <p className="text-sm text-muted-foreground">No GDP Distribution data available.</p>
            </Card>
        )}
      </div>
    </TabsContent>
  );
};


// Trends Tab - Shows placeholder data if real data is missing
const TrendsTab: React.FC<{ charts: ChartData }> = ({ charts }) => {
    const trendDataToDisplay = (charts?.trends && charts.trends.length > 0) ? charts.trends : sampleTimeSeriesData;
    const hasTrendsData = trendDataToDisplay.length > 0;
    const trendKeys = hasTrendsData ? Object.keys(trendDataToDisplay[0]).filter(key => key !== 'year') : [];
    const trendColors = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))'];

   return (
    <TabsContent value="trends" className="p-4 space-y-4 m-0">
     {hasTrendsData ? (
        <ChartCard title={charts?.trends && charts.trends.length > 0 ? "Data Trends Over Time" : "Sample Trends Data"} icon={<TrendingUp className="h-4 w-4 text-blue-500" />} height={300} >
          <LineChart data={trendDataToDisplay}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="year" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
            <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" tickFormatter={(value) => typeof value === 'number' ? value.toLocaleString() : value}/>
            <Tooltip contentStyle={customTooltipStyle} formatter={(value: number | string) => typeof value === 'number' ? value.toLocaleString() : value}/>
            <Fragment>
              {trendKeys.map((key, index) => (
                   <Line key={key} type="monotone" dataKey={key} stroke={trendColors[index % Number(trendColors.length)]} strokeWidth={2} dot={false} name={key.charAt(0).toUpperCase() + key.slice(1)} />
              ))}
            </Fragment>
          </LineChart>
        </ChartCard>
     ) : (
         <Card className="p-4 rounded-lg bg-card border border-border flex items-center justify-center min-h-[348px]">
             <p className="text-sm text-muted-foreground">No Trends data available.</p>
         </Card>
     )}
    </TabsContent>
   );
};

// --- MAIN COMPONENT ---
const DataPanel: React.FC<DataPanelProps> = ({ geoData = [], tasks = [], charts = {} }) => {
  const [activeTab, setActiveTab] = useState('attributes');

  return (
    <div className="h-full bg-background text-foreground">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="h-full flex flex-col">
         {/* Header and Tabs */}
         <div className="p-4 border-b border-border bg-card flex-shrink-0">
           <DataPanelHeader />
           <TabsList className="grid w-full grid-cols-3 mt-4">
             <TabsTrigger value="attributes" className="flex items-center gap-2 data-[state=active]:bg-muted data-[state=active]:text-foreground"> <Eye className="h-4 w-4" /> Attributes </TabsTrigger>
             <TabsTrigger value="charts" className="flex items-center gap-2 data-[state=active]:bg-muted data-[state=active]:text-foreground"> <BarChart3 className="h-4 w-4" /> Charts </TabsTrigger>
             <TabsTrigger value="trends" className="flex items-center gap-2 data-[state=active]:bg-muted data-[state=active]:text-foreground"> <TrendingUp className="h-4 w-4" /> Trends </TabsTrigger>
           </TabsList>
         </div>
         {/* Tab Content */}
        <div className="flex-1 overflow-auto">
          <AttributesTab geoData={geoData} tasks={tasks} />
          <ChartsTab charts={charts} />
          <TrendsTab charts={charts} />
        </div>
      </Tabs>
    </div>
  );
};

export default DataPanel;

